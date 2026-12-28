// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IKyroPool, ITokenPool} from "./interfaces/IKyroInterfaces.sol";

/// @title Treasury
/// @notice UUPS vault holding USDC fees, $KYRO reward reserves, and slashed bonds.
contract Treasury is Initializable, AccessControlUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable {
    using SafeERC20 for IERC20;

    bytes32 public constant REWARDS_ROLE = keccak256("REWARDS_ROLE");
    bytes32 public constant SEEDER_ROLE = keccak256("SEEDER_ROLE");

    IERC20 public kyroToken;
    IERC20 public usdcToken;

    event KyroDisbursed(address indexed to, uint256 amount);
    event PoolSeeded(address indexed pool, address indexed token, uint256 beatAmt, uint256 missAmt);
    event TokenPoolBoostFunded(address indexed pool, uint256 amount);
    event FundsAllocated(address indexed token, address indexed to, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error EthTransferFailed();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address kyroToken_, address usdcToken_) external initializer {
        if (admin == address(0) || kyroToken_ == address(0) || usdcToken_ == address(0)) {
            revert ZeroAddress();
        }
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        kyroToken = IERC20(kyroToken_);
        usdcToken = IERC20(usdcToken_);

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(SEEDER_ROLE, admin);
    }

    /// @notice Disburses $KYRO rewards to users via RewardsManager.
    function disburseKyro(address to, uint256 amount) external onlyRole(REWARDS_ROLE) nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        kyroToken.safeTransfer(to, amount);
        emit KyroDisbursed(to, amount);
    }

    /// @notice Seeds initial liquidity into an EarningsPool or TokenPool.
    function seedEarningsPool(address pool, uint256 beatAmt, uint256 missAmt)
        external
        onlyRole(SEEDER_ROLE)
        nonReentrant
    {
        if (pool == address(0)) revert ZeroAddress();
        uint256 total = beatAmt + missAmt;
        if (total == 0) revert ZeroAmount();

        address tokenAddr = IKyroPool(pool).settlementToken();
        IERC20(tokenAddr).forceApprove(pool, total);
        IKyroPool(pool).seedPool(beatAmt, missAmt);
        IERC20(tokenAddr).forceApprove(pool, 0);

        emit PoolSeeded(pool, tokenAddr, beatAmt, missAmt);
    }

    /// @notice Funds the bonus $KYRO prize pool on a TokenPool.
    function fundTokenPoolBoost(address pool, uint256 amount) external onlyRole(SEEDER_ROLE) nonReentrant {
        if (pool == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        kyroToken.forceApprove(pool, amount);
        ITokenPool(pool).fundBoost(amount);
        kyroToken.forceApprove(pool, 0);

        emit TokenPoolBoostFunded(pool, amount);
    }

    /// @notice Admin / Timelock treasury allocation or withdrawal. Pass address(0) for native ETH.
    function allocateFunds(address token, address to, uint256 amount)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
        nonReentrant
    {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert EthTransferFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
        emit FundsAllocated(token, to, amount);
    }

    /// @notice Supports version checking on UUPS upgrades.
    function version() external pure virtual returns (string memory) {
        return "1.0.0";
    }

    receive() external payable {}

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
