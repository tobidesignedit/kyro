// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IKyroPool, IPoolFactory, IResolutionModule, PoolState} from "./interfaces/IKyroInterfaces.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title ResolutionModule
/// @notice UUPS resolution workflow with 24h bonded dispute window, resolver proposals, admin arbitration, and stale cancels.
contract ResolutionModule is
    Initializable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    IResolutionModule
{
    using SafeERC20 for IERC20;

    bytes32 public constant FACTORY_ROLE = keccak256("FACTORY_ROLE");
    bytes32 public constant RESOLVER_ROLE = keccak256("RESOLVER_ROLE");

    uint256 public constant DISPUTE_WINDOW = 24 hours;
    uint256 public constant STALE_CANCEL_DELAY = 7 days;

    IERC20 public usdcToken;
    address public factory;
    address public treasury;
    uint256 public disputeBond;

    struct ResolutionInfo {
        bool registered;
        bool proposedBeat;
        uint256 disputeDeadline;
        string evidenceUri;
        bool disputed;
        address challenger;
        uint256 lockedBond;
        string disputeReason;
        bool resolved;
    }

    mapping(address => ResolutionInfo) private _resolutions;

    event DisputeBondUpdated(uint256 newBond);
    event DisputeResolved(address indexed pool, bool finalBeat, bool upholdChallenger, uint256 bondAmount);

    error ZeroAddress();
    error ZeroAmount();
    error PoolNotRegistered();
    error InvalidPoolState();
    error DisputeWindowClosed();
    error DisputeWindowOpen();
    error AlreadyDisputed();
    error NotDisputed();
    error AlreadyResolved();
    error NotAuthorizedToCancel();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address usdcToken_, address factory_, address treasury_) external initializer {
        if (admin == address(0) || usdcToken_ == address(0) || factory_ == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        usdcToken = IERC20(usdcToken_);
        factory = factory_;
        treasury = treasury_;
        disputeBond = 250e6; // 250 USDC

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FACTORY_ROLE, admin);
        _grantRole(FACTORY_ROLE, factory_);
        _grantRole(RESOLVER_ROLE, admin);
    }

    function registerPool(address pool) external override onlyRole(FACTORY_ROLE) {
        if (pool == address(0)) revert ZeroAddress();
        _resolutions[pool].registered = true;
    }

    /// @notice Proposes a Beat/Miss outcome on a locked pool and starts the 24h dispute window.
    function proposeOutcome(address pool, bool isBeat, string calldata evidenceUri)
        external
        onlyRole(RESOLVER_ROLE)
        nonReentrant
    {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();
        if (IKyroPool(pool).state() != PoolState.Locked) revert InvalidPoolState();

        uint256 deadline = block.timestamp + DISPUTE_WINDOW;
        info.proposedBeat = isBeat;
        info.disputeDeadline = deadline;
        info.evidenceUri = evidenceUri;

        IKyroPool(pool).markResolving(isBeat);
        emit KyroEvents.OutcomeProposed(pool, isBeat, deadline, evidenceUri);
    }

    /// @notice Challenges a proposed outcome before the 24h deadline by locking the USDC dispute bond.
    function disputeOutcome(address pool, string calldata reason) external nonReentrant {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();
        if (IKyroPool(pool).state() != PoolState.Resolving) revert InvalidPoolState();
        if (info.disputed) revert AlreadyDisputed();
        if (block.timestamp >= info.disputeDeadline) revert DisputeWindowClosed();

        uint256 bond = disputeBond;
        info.disputed = true;
        info.challenger = msg.sender;
        info.lockedBond = bond;
        info.disputeReason = reason;

        usdcToken.safeTransferFrom(msg.sender, address(this), bond);
        emit KyroEvents.OutcomeDisputed(pool, msg.sender, bond, reason);
    }

    /// @notice Admin arbitration for disputed pools; refunds bond if upheld, slashes to Treasury otherwise.
    function resolveDispute(address pool, bool finalBeat, bool upholdChallenger)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
        nonReentrant
    {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();
        if (IKyroPool(pool).state() != PoolState.Resolving) revert InvalidPoolState();
        if (!info.disputed) revert NotDisputed();
        if (info.resolved) revert AlreadyResolved();

        info.resolved = true;
        uint256 bond = info.lockedBond;
        info.lockedBond = 0;

        if (bond > 0) {
            if (upholdChallenger) {
                usdcToken.safeTransfer(info.challenger, bond);
            } else {
                usdcToken.safeTransfer(treasury, bond);
            }
        }

        IKyroPool(pool).finalizeSettled(finalBeat);
        IPoolFactory(factory).onPoolSettled(pool, true);

        emit DisputeResolved(pool, finalBeat, upholdChallenger, bond);
    }

    /// @notice Permissionlessly finalizes an undisputed outcome after the 24h dispute window.
    function finalizeOutcome(address pool) external nonReentrant {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();
        if (IKyroPool(pool).state() != PoolState.Resolving) revert InvalidPoolState();
        if (info.disputed) revert AlreadyDisputed();
        if (info.resolved) revert AlreadyResolved();
        if (block.timestamp < info.disputeDeadline) revert DisputeWindowOpen();

        info.resolved = true;
        IKyroPool(pool).finalizeSettled(info.proposedBeat);
        IPoolFactory(factory).onPoolSettled(pool, true);
    }

    /// @notice Cancels a pool and returns creator bond (admin anytime before settlement, or anyone after reportTime + 7d).
    function cancelPool(address pool, string calldata reason) external nonReentrant {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();

        PoolState st = IKyroPool(pool).state();
        if (st == PoolState.Settled || st == PoolState.Cancelled) revert InvalidPoolState();

        bool isAdmin = hasRole(DEFAULT_ADMIN_ROLE, msg.sender);
        bool isStale = (st == PoolState.Open || st == PoolState.Locked)
            && block.timestamp >= IKyroPool(pool).reportTime() + STALE_CANCEL_DELAY;

        if (!isAdmin && !isStale) revert NotAuthorizedToCancel();

        _refundDisputeBondIfAny(info);
        info.resolved = true;

        IKyroPool(pool).markCancelled(reason);
        IPoolFactory(factory).onPoolSettled(pool, true);
    }

    /// @notice Cancels a pool and slashes the creator's bond to Treasury.
    function cancelAndSlashBond(address pool, string calldata reason)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
        nonReentrant
    {
        ResolutionInfo storage info = _resolutions[pool];
        if (!info.registered) revert PoolNotRegistered();

        PoolState st = IKyroPool(pool).state();
        if (st == PoolState.Settled || st == PoolState.Cancelled) revert InvalidPoolState();

        _refundDisputeBondIfAny(info);
        info.resolved = true;

        IKyroPool(pool).markCancelled(reason);
        IPoolFactory(factory).onPoolSettled(pool, false);
    }

    function setDisputeBond(uint256 newBond) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newBond == 0) revert ZeroAmount();
        disputeBond = newBond;
        emit DisputeBondUpdated(newBond);
    }

    function getResolutionInfo(address pool) external view returns (ResolutionInfo memory) {
        return _resolutions[pool];
    }

    function _refundDisputeBondIfAny(ResolutionInfo storage info) private {
        uint256 bond = info.lockedBond;
        if (bond > 0) {
            info.lockedBond = 0;
            usdcToken.safeTransfer(info.challenger, bond);
        }
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
