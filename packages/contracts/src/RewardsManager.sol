// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ITierRegistry, IConvictionLock, IRewardsManager, ITreasury} from "./interfaces/IKyroInterfaces.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title RewardsManager
/// @notice UUPS manager computing $KYRO bonus back from winning net profit, supporting instant claim or 2x 4-week lock.
/// @dev Claim and lock paths are NEVER paused.
contract RewardsManager is
    Initializable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    IRewardsManager
{
    bytes32 public constant FACTORY_ROLE = keccak256("FACTORY_ROLE");
    uint256 public constant LOCK_DURATION = 28 days;

    ITreasury public treasury;
    ITierRegistry public tierRegistry;
    IConvictionLock public convictionLock;

    uint256 public override kyroPerUsdc;
    uint256 public lockBoostBps; // 20_000 = 2x base tier bonus
    uint256 private _nextBonusLockId;

    mapping(address => bool) public isRegisteredPool;
    mapping(address => mapping(address => PendingBonus)) private _pending;
    mapping(address => address[]) private _userPendingPools;

    mapping(uint256 => address) public bonusLockOwner;
    mapping(uint256 => BonusLock) private _bonusLocks;
    mapping(address => uint256[]) private _userBonusLockIds;

    event RewardsConfigUpdated(uint256 kyroPerUsdc, uint256 lockBoostBps);

    error ZeroAddress();
    error ZeroAmount();
    error NotRegisteredPool();
    error NoBonusAvailable();
    error BonusAlreadyProcessed();
    error NotLockOwner();
    error BonusLockNotMatured();
    error AlreadyClaimed();
    error InvalidBoost();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address admin,
        address treasury_,
        address tierRegistry_,
        address convictionLock_
    ) external initializer {
        if (
            admin == address(0) || treasury_ == address(0) || tierRegistry_ == address(0)
                || convictionLock_ == address(0)
        ) {
            revert ZeroAddress();
        }
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        treasury = ITreasury(treasury_);
        tierRegistry = ITierRegistry(tierRegistry_);
        convictionLock = IConvictionLock(convictionLock_);
        kyroPerUsdc = 10e18; // 10 $KYRO per 1 USDC net profit
        lockBoostBps = 20_000; // 2x base tier bonus
        _nextBonusLockId = 1;

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FACTORY_ROLE, admin);
    }

    function registerPool(address pool) external override onlyRole(FACTORY_ROLE) {
        if (pool == address(0)) revert ZeroAddress();
        isRegisteredPool[pool] = true;
    }

    /// @notice Records a winning net profit entry. Called strictly by registered pools on win (never on refund).
    function recordWin(address pool, address user, uint256 netProfitUsdc) external override {
        if (!isRegisteredPool[msg.sender] || msg.sender != pool) revert NotRegisteredPool();
        if (user == address(0) || netProfitUsdc == 0) return;

        PendingBonus storage existing = _pending[user][pool];
        if (existing.pool != address(0)) return; // Already recorded for this pool

        (uint8 tier,) = tierRegistry.getEffectiveTier(user);
        ITierRegistry.TierConfig memory cfg = tierRegistry.getTierConfig(tier);
        uint256 convictionBps = convictionLock.getActiveMultiplierBps(user);

        uint256 profitKyro = Math.mulDiv(netProfitUsdc, kyroPerUsdc, 1e6);
        uint256 baseBonusKyro = Math.mulDiv(profitKyro, cfg.bonusBackBps, 10_000);
        uint256 convictionBonusKyro = Math.mulDiv(profitKyro, convictionBps, 10_000);

        if (baseBonusKyro + convictionBonusKyro == 0) return;

        _pending[user][pool] = PendingBonus({
            pool: pool,
            profitKyro: profitKyro,
            baseBonusKyro: baseBonusKyro,
            convictionBonusKyro: convictionBonusKyro,
            claimed: false,
            locked: false
        });
        _userPendingPools[user].push(pool);
    }

    /// @notice Claims pending tier + conviction bonus instantly. NEVER paused.
    function claimBonusInstant(address pool) external nonReentrant {
        PendingBonus storage pb = _pending[msg.sender][pool];
        if (pb.pool == address(0)) revert NoBonusAvailable();
        if (pb.claimed || pb.locked) revert BonusAlreadyProcessed();

        pb.claimed = true;
        uint256 total = pb.baseBonusKyro + pb.convictionBonusKyro;

        treasury.disburseKyro(msg.sender, total);
        emit KyroEvents.BonusClaimed(pool, msg.sender, total, false);
    }

    /// @notice Locks pending bonus for 28 days to double the base tier bonus. NEVER paused.
    function lockBonusFourWeeks(address pool) external nonReentrant returns (uint256 lockId) {
        PendingBonus storage pb = _pending[msg.sender][pool];
        if (pb.pool == address(0)) revert NoBonusAvailable();
        if (pb.claimed || pb.locked) revert BonusAlreadyProcessed();

        pb.locked = true;
        uint256 lockedAmount = Math.mulDiv(pb.baseBonusKyro, lockBoostBps, 10_000) + pb.convictionBonusKyro;
        uint256 unlockTime = block.timestamp + LOCK_DURATION;

        lockId = _nextBonusLockId++;
        bonusLockOwner[lockId] = msg.sender;
        _bonusLocks[lockId] = BonusLock({
            lockId: lockId,
            pool: pool,
            kyroAmount: lockedAmount,
            unlockTime: unlockTime,
            claimed: false
        });
        _userBonusLockIds[msg.sender].push(lockId);

        emit KyroEvents.BonusLocked(pool, msg.sender, lockId, lockedAmount, unlockTime);
    }

    /// @notice Claims a matured 28-day locked bonus from Treasury. NEVER paused.
    function claimLockedBonus(uint256 lockId) external nonReentrant {
        if (bonusLockOwner[lockId] != msg.sender) revert NotLockOwner();
        BonusLock storage bl = _bonusLocks[lockId];
        if (bl.claimed) revert AlreadyClaimed();
        if (block.timestamp < bl.unlockTime) revert BonusLockNotMatured();

        bl.claimed = true;
        uint256 amount = bl.kyroAmount;
        treasury.disburseKyro(msg.sender, amount);

        emit KyroEvents.BonusClaimed(bl.pool, msg.sender, amount, true);
    }

    function setConfig(uint256 newKyroPerUsdc, uint256 newLockBoostBps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newKyroPerUsdc == 0) revert ZeroAmount();
        if (newLockBoostBps < 10_000) revert InvalidBoost();
        kyroPerUsdc = newKyroPerUsdc;
        lockBoostBps = newLockBoostBps;
        emit RewardsConfigUpdated(newKyroPerUsdc, newLockBoostBps);
    }

    function getPendingBonus(address pool, address user) external view override returns (PendingBonus memory) {
        return _pending[user][pool];
    }

    function getUserPendingPools(address user) external view override returns (address[] memory) {
        return _userPendingPools[user];
    }

    function getUserBonusLocks(address user) external view override returns (BonusLock[] memory result) {
        uint256[] storage ids = _userBonusLockIds[user];
        result = new BonusLock[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            result[i] = _bonusLocks[ids[i]];
        }
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
