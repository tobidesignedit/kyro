// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ITierBadge, ITierRegistry} from "./interfaces/IKyroInterfaces.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title TierRegistry
/// @notice UUPS registry tracking lifetime wagered volume, monotonic earned tiers, and optional team-granted tiers.
contract TierRegistry is Initializable, AccessControlUpgradeable, UUPSUpgradeable, ITierRegistry {
    bytes32 public constant FACTORY_ROLE = keccak256("FACTORY_ROLE");
    bytes32 public constant TIER_GRANTER_ROLE = keccak256("TIER_GRANTER_ROLE");

    struct TierGrant {
        uint8 tier;
        string reason;
        uint256 expiresAt; // 0 = no expiry
        address grantedBy;
        bool active;
    }

    ITierBadge public tierBadge;

    mapping(uint8 => TierConfig) private _tierConfigs;
    mapping(address => bool) public isRegisteredPool;
    mapping(address => uint256) public lifetimeWagered;
    mapping(address => uint8) public earnedTier;
    mapping(address => TierGrant) private _grants;

    error ZeroAddress();
    error InvalidTier();
    error NotRegisteredPool();
    error InvalidExpiry();
    error NoActiveGrant();
    error GrantNotExpired();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address tierBadge_) external initializer {
        if (admin == address(0) || tierBadge_ == address(0)) revert ZeroAddress();
        __AccessControl_init();
        __UUPSUpgradeable_init();

        tierBadge = ITierBadge(tierBadge_);

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FACTORY_ROLE, admin);
        _grantRole(TIER_GRANTER_ROLE, admin);

        // Tier 1: Scout
        _tierConfigs[1] = TierConfig({
            thresholdUsdc: 0,
            bonusBackBps: 500,
            feeDiscountBps: 0,
            maxBetUsdc: 500e6,
            earlyAccessSeconds: 0
        });
        // Tier 2: Runner
        _tierConfigs[2] = TierConfig({
            thresholdUsdc: 1_000e6,
            bonusBackBps: 700,
            feeDiscountBps: 1_000,
            maxBetUsdc: 2_500e6,
            earlyAccessSeconds: 0
        });
        // Tier 3: Operator
        _tierConfigs[3] = TierConfig({
            thresholdUsdc: 10_000e6,
            bonusBackBps: 1_000,
            feeDiscountBps: 2_000,
            maxBetUsdc: 10_000e6,
            earlyAccessSeconds: 3_600
        });
        // Tier 4: Apex
        _tierConfigs[4] = TierConfig({
            thresholdUsdc: 50_000e6,
            bonusBackBps: 1_200,
            feeDiscountBps: 3_000,
            maxBetUsdc: 50_000e6,
            earlyAccessSeconds: 86_400
        });
    }

    function registerPool(address pool) external override onlyRole(FACTORY_ROLE) {
        if (pool == address(0)) revert ZeroAddress();
        isRegisteredPool[pool] = true;
    }

    /// @notice Records USDC-equivalent wager volume for a user and monotonically upgrades earned tier.
    function recordWager(address user, uint256 usdcAmount) external override {
        if (!isRegisteredPool[msg.sender]) revert NotRegisteredPool();
        if (user == address(0) || usdcAmount == 0) return;

        (uint8 oldEffective,) = getEffectiveTier(user);

        uint256 newVolume = lifetimeWagered[user] + usdcAmount;
        lifetimeWagered[user] = newVolume;

        uint8 currentEarned = earnedTier[user];
        if (currentEarned == 0) currentEarned = 1;

        uint8 calculatedTier = _tierForVolume(newVolume);
        if (calculatedTier > currentEarned) {
            earnedTier[user] = calculatedTier;
        } else if (earnedTier[user] == 0) {
            earnedTier[user] = 1;
        }

        (uint8 newEffective, bool isGranted) = getEffectiveTier(user);
        tierBadge.mintOrUpdate(user, newEffective, isGranted);

        if (newEffective > oldEffective) {
            emit KyroEvents.TierUpgraded(user, oldEffective, newEffective, newVolume);
        }
    }

    /// @notice Subtracts refunded wager volume (floored at 0) while preserving earned tier (tiers never drop).
    function subtractRefundedWager(address user, uint256 usdcAmount) external override {
        if (!isRegisteredPool[msg.sender]) revert NotRegisteredPool();
        if (user == address(0) || usdcAmount == 0) return;

        uint256 current = lifetimeWagered[user];
        lifetimeWagered[user] = usdcAmount >= current ? 0 : current - usdcAmount;
    }

    /// @notice Grants a temporary or permanent tier boost to a user. Never lowers an earned tier.
    function grantTier(address user, uint8 tier, string calldata reason, uint256 expiresAt)
        external
        onlyRole(TIER_GRANTER_ROLE)
    {
        if (user == address(0)) revert ZeroAddress();
        if (tier < 1 || tier > 4) revert InvalidTier();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();

        _grants[user] = TierGrant({
            tier: tier,
            reason: reason,
            expiresAt: expiresAt,
            grantedBy: msg.sender,
            active: true
        });

        (uint8 effective, bool isGranted) = getEffectiveTier(user);
        tierBadge.mintOrUpdate(user, effective, isGranted);

        emit KyroEvents.TierGranted(user, tier, msg.sender, reason, expiresAt);
    }

    /// @notice Ends a team-granted tier. Callable by TIER_GRANTER_ROLE anytime, or permissionlessly once expired.
    function endTierGrant(address user) external {
        TierGrant memory grant = _grants[user];
        if (!grant.active) revert NoActiveGrant();

        bool isGranter = hasRole(TIER_GRANTER_ROLE, msg.sender);
        bool isExpired = grant.expiresAt != 0 && block.timestamp >= grant.expiresAt;
        if (!isGranter && !isExpired) revert GrantNotExpired();

        uint8 prevGrantedTier = grant.tier;
        delete _grants[user];

        (uint8 newEffective, bool isGranted) = getEffectiveTier(user);
        tierBadge.mintOrUpdate(user, newEffective, isGranted);

        emit KyroEvents.TierGrantEnded(user, prevGrantedTier, newEffective);
    }

    function getEffectiveTier(address user) public view override returns (uint8 tier, bool isGranted) {
        uint8 earned = earnedTier[user];
        if (earned == 0) earned = 1;

        TierGrant memory grant = _grants[user];
        bool grantActive = grant.active && (grant.expiresAt == 0 || block.timestamp < grant.expiresAt);

        if (grantActive && grant.tier > earned) {
            return (grant.tier, true);
        }
        return (earned, false);
    }

    function getTierConfig(uint8 tier) external view override returns (TierConfig memory) {
        if (tier < 1 || tier > 4) revert InvalidTier();
        return _tierConfigs[tier];
    }

    function getUserTierInfo(address user) external view override returns (UserTierInfo memory) {
        uint8 earned = earnedTier[user];
        if (earned == 0) earned = 1;
        TierGrant memory grant = _grants[user];
        bool grantActive = grant.active && (grant.expiresAt == 0 || block.timestamp < grant.expiresAt);
        (uint8 effective, bool isGranted) = getEffectiveTier(user);

        return UserTierInfo({
            earnedTier: earned,
            grantedTier: grantActive ? grant.tier : 0,
            effectiveTier: effective,
            isGranted: isGranted,
            lifetimeWagered: lifetimeWagered[user],
            grantedExpiresAt: grantActive ? grant.expiresAt : 0,
            grantedReason: grantActive ? grant.reason : "",
            grantedBy: grantActive ? grant.grantedBy : address(0)
        });
    }

    function _tierForVolume(uint256 volume) private view returns (uint8) {
        if (volume >= _tierConfigs[4].thresholdUsdc) return 4;
        if (volume >= _tierConfigs[3].thresholdUsdc) return 3;
        if (volume >= _tierConfigs[2].thresholdUsdc) return 2;
        return 1;
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
