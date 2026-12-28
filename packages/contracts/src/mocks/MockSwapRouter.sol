// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ISwapRouter} from "../interfaces/IKyroInterfaces.sol";
import {MockERC20} from "./MockERC20.sol";

/// @title MockSwapRouter
/// @notice Testnet/local swap router converting ETH->USDC ($3,200) and USDT->USDC (1:1) with slippage checks.
contract MockSwapRouter is ISwapRouter {
    using SafeERC20 for IERC20;

    uint256 public ethPriceUsdc = 3_200e6; // $3,200 per ETH (6 decimals)
    address public usdt;
    address public usdc;

    error UnsupportedPair();
    error SlippageExceeded(uint256 amountOut, uint256 minAmountOut);
    error ZeroAmount();

    constructor(address usdt_, address usdc_) {
        usdt = usdt_;
        usdc = usdc_;
    }

    function swapExactInputSingle(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address recipient
    ) external override returns (uint256 amountOut) {
        if (amountIn == 0) revert ZeroAmount();
        if (tokenIn != usdt || tokenOut != usdc) revert UnsupportedPair();

        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        amountOut = amountIn; // 1:1 USDT -> USDC (both 6 dec)
        if (amountOut < minAmountOut) revert SlippageExceeded(amountOut, minAmountOut);

        _deliverOut(tokenOut, recipient, amountOut);
    }

    function swapExactETHForToken(address tokenOut, uint256 minAmountOut, address recipient)
        external
        payable
        override
        returns (uint256 amountOut)
    {
        if (msg.value == 0) revert ZeroAmount();
        if (tokenOut != usdc) revert UnsupportedPair();

        amountOut = Math.mulDiv(msg.value, ethPriceUsdc, 1e18);
        if (amountOut < minAmountOut) revert SlippageExceeded(amountOut, minAmountOut);

        _deliverOut(tokenOut, recipient, amountOut);
    }

    function _deliverOut(address tokenOut, address recipient, uint256 amountOut) private {
        uint256 bal = IERC20(tokenOut).balanceOf(address(this));
        if (bal >= amountOut) {
            IERC20(tokenOut).safeTransfer(recipient, amountOut);
        } else {
            MockERC20(tokenOut).faucet(recipient, amountOut);
        }
    }

    receive() external payable {}
}
