// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IKyroPool, ISwapRouter, PoolState, Outcome} from "./interfaces/IKyroInterfaces.sol";

/// @title EntryRouter
/// @notice UUPS convenience router for USDC/USDT/ETH/KYRO betting and 1-click claimAll across multiple pools.
contract EntryRouter is Initializable, AccessControlUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable {
    using SafeERC20 for IERC20;

    IERC20 public usdcToken;
    IERC20 public usdtToken;
    IERC20 public kyroToken;
    ISwapRouter public swapRouter;

    event ClaimAllExecuted(address indexed user, uint256 poolsProcessed);
    event SwapRouterUpdated(address newRouter);

    error ZeroAddress();
    error ZeroAmount();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address admin,
        address usdcToken_,
        address usdtToken_,
        address kyroToken_,
        address swapRouter_
    ) external initializer {
        if (admin == address(0) || usdcToken_ == address(0) || usdtToken_ == address(0) || kyroToken_ == address(0)) {
            revert ZeroAddress();
        }
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        usdcToken = IERC20(usdcToken_);
        usdtToken = IERC20(usdtToken_);
        kyroToken = IERC20(kyroToken_);
        swapRouter = ISwapRouter(swapRouter_);

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function betWithUSDC(address pool, bool isBeat, uint256 amount) external nonReentrant {
        if (pool == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        usdcToken.safeTransferFrom(msg.sender, address(this), amount);
        usdcToken.forceApprove(pool, amount);
        IKyroPool(pool).placeBetFor(msg.sender, isBeat, amount);
        usdcToken.forceApprove(pool, 0);
    }

    function betWithUSDT(address pool, bool isBeat, uint256 amount, uint256 minUsdcOut)
        external
        nonReentrant
        returns (uint256 usdcOut)
    {
        if (pool == address(0) || address(swapRouter) == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        usdtToken.safeTransferFrom(msg.sender, address(this), amount);
        usdtToken.forceApprove(address(swapRouter), amount);
        usdcOut = swapRouter.swapExactInputSingle(address(usdtToken), address(usdcToken), amount, minUsdcOut, address(this));
        usdtToken.forceApprove(address(swapRouter), 0);

        usdcToken.forceApprove(pool, usdcOut);
        IKyroPool(pool).placeBetFor(msg.sender, isBeat, usdcOut);
        usdcToken.forceApprove(pool, 0);
    }

    function betWithETH(address pool, bool isBeat, uint256 minUsdcOut)
        external
        payable
        nonReentrant
        returns (uint256 usdcOut)
    {
        if (pool == address(0) || address(swapRouter) == address(0)) revert ZeroAddress();
        if (msg.value == 0) revert ZeroAmount();

        usdcOut = swapRouter.swapExactETHForToken{value: msg.value}(address(usdcToken), minUsdcOut, address(this));

        usdcToken.forceApprove(pool, usdcOut);
        IKyroPool(pool).placeBetFor(msg.sender, isBeat, usdcOut);
        usdcToken.forceApprove(pool, 0);
    }

    function betWithKYRO(address tokenPool, bool isBeat, uint256 amount) external nonReentrant {
        if (tokenPool == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        kyroToken.safeTransferFrom(msg.sender, address(this), amount);
        kyroToken.forceApprove(tokenPool, amount);
        IKyroPool(tokenPool).placeBetFor(msg.sender, isBeat, amount);
        kyroToken.forceApprove(tokenPool, 0);
    }

    /// @notice Claims eligible payouts or refunds for `msg.sender` across all supplied pools in one transaction.
    function claimAll(address[] calldata pools) external nonReentrant returns (uint256 processed) {
        for (uint256 i = 0; i < pools.length; i++) {
            IKyroPool pool = IKyroPool(pools[i]);
            if (pool.claimed(msg.sender)) continue;

            PoolState st = pool.state();
            if (st == PoolState.Settled) {
                Outcome out = pool.outcome();
                uint256 winStake = out == Outcome.Beat ? pool.userBeat(msg.sender) : pool.userMiss(msg.sender);
                if (winStake > 0) {
                    pool.claimPayoutFor(msg.sender);
                    processed++;
                }
            } else if (st == PoolState.Cancelled) {
                uint256 refundAmt = pool.userBeat(msg.sender) + pool.userMiss(msg.sender);
                if (refundAmt > 0) {
                    pool.claimRefundFor(msg.sender);
                    processed++;
                }
            }
        }
        emit ClaimAllExecuted(msg.sender, processed);
    }

    function setSwapRouter(address newRouter) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newRouter == address(0)) revert ZeroAddress();
        swapRouter = ISwapRouter(newRouter);
        emit SwapRouterUpdated(newRouter);
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
