// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IConvictionLock} from "./interfaces/IKyroInterfaces.sol";

/// @title ConvictionLock
/// @notice UUPS vault where users lock $KYRO for >= 7 days to earn up to +15% conviction bonus multiplier.
/// @dev unlock() is NEVER paused.
contract ConvictionLock is
    Initializable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    IConvictionLock
{
    using SafeERC20 for IERC20;

    uint256 public constant MIN_LOCK_DURATION = 7 days;
    uint256 public constant HARD_MAX_MULTIPLIER_BPS = 1_500; // +15% hard cap

    IERC20 public kyroToken;
    uint256 public maxMultiplierBps;
    uint256 public fullMultiplierStake;
    uint256 private _nextLockId;

    mapping(uint256 => address) public lockOwner;
    mapping(uint256 => LockPosition) private _locks;
    mapping(address => uint256[]) private _userLockIds;

    event KyroLocked(address indexed user, uint256 indexed lockId, uint256 amount, uint256 unlockTime);
    event KyroUnlocked(address indexed user, uint256 indexed lockId, uint256 amount);
    event MultiplierConfigUpdated(uint256 maxMultiplierBps, uint256 fullMultiplierStake);

    error ZeroAddress();
    error ZeroAmount();
    error DurationTooShort();
    error NotLockOwner();
    error AlreadyUnlocked();
    error LockNotExpired();
    error MultiplierExceedsCap();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address kyroToken_) external initializer {
        if (admin == address(0) || kyroToken_ == address(0)) revert ZeroAddress();
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        kyroToken = IERC20(kyroToken_);
        maxMultiplierBps = 1_500; // +15%
        fullMultiplierStake = 10_000e18; // 10,000 $KYRO
        _nextLockId = 1;

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function lock(uint256 amount, uint256 duration) external nonReentrant returns (uint256 lockId) {
        if (amount == 0) revert ZeroAmount();
        if (duration < MIN_LOCK_DURATION) revert DurationTooShort();

        kyroToken.safeTransferFrom(msg.sender, address(this), amount);

        lockId = _nextLockId++;
        uint256 unlockTime = block.timestamp + duration;

        lockOwner[lockId] = msg.sender;
        _locks[lockId] = LockPosition({
            lockId: lockId,
            amount: amount,
            unlockTime: unlockTime,
            unlocked: false
        });
        _userLockIds[msg.sender].push(lockId);

        emit KyroLocked(msg.sender, lockId, amount, unlockTime);
    }

    /// @notice Withdraws unlocked $KYRO once unlockTime has elapsed. NEVER paused.
    function unlock(uint256 lockId) external nonReentrant {
        if (lockOwner[lockId] != msg.sender) revert NotLockOwner();
        LockPosition storage pos = _locks[lockId];
        if (pos.unlocked) revert AlreadyUnlocked();
        if (block.timestamp < pos.unlockTime) revert LockNotExpired();

        pos.unlocked = true;
        uint256 amount = pos.amount;
        kyroToken.safeTransfer(msg.sender, amount);

        emit KyroUnlocked(msg.sender, lockId, amount);
    }

    function setMultiplierConfig(uint256 newMaxMultiplierBps, uint256 newFullMultiplierStake)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (newMaxMultiplierBps > HARD_MAX_MULTIPLIER_BPS) revert MultiplierExceedsCap();
        if (newFullMultiplierStake == 0) revert ZeroAmount();
        maxMultiplierBps = newMaxMultiplierBps;
        fullMultiplierStake = newFullMultiplierStake;
        emit MultiplierConfigUpdated(newMaxMultiplierBps, newFullMultiplierStake);
    }

    function getActiveMultiplierBps(address user) public view override returns (uint256) {
        uint256[] storage ids = _userLockIds[user];
        uint256 totalActive;
        for (uint256 i = 0; i < ids.length; i++) {
            LockPosition storage pos = _locks[ids[i]];
            if (!pos.unlocked && pos.unlockTime > block.timestamp) {
                totalActive += pos.amount;
            }
        }
        if (totalActive == 0 || fullMultiplierStake == 0) return 0;
        uint256 bps = Math.mulDiv(totalActive, maxMultiplierBps, fullMultiplierStake);
        return bps > maxMultiplierBps ? maxMultiplierBps : bps;
    }

    function getUserLocks(address user) external view override returns (LockPosition[] memory result) {
        uint256[] storage ids = _userLockIds[user];
        result = new LockPosition[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            result[i] = _locks[ids[i]];
        }
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
