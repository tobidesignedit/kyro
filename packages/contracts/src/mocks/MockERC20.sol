// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title MockERC20
/// @notice Testnet/local mock stablecoin (USDC/USDT 6 decimals) with chainid-gated public faucet.
contract MockERC20 is ERC20, Ownable {
    uint8 private immutable _decimals;

    error FaucetDisabledOnMainnet();
    error ZeroAddress();

    constructor(string memory name_, string memory symbol_, uint8 decimals_, address owner_)
        ERC20(name_, symbol_)
        Ownable(owner_)
    {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        _mint(to, amount);
    }

    /// @notice Public faucet strictly restricted to Local Anvil (31337) and Robinhood Chain Testnet (46630).
    function faucet(address to, uint256 amount) external {
        if (block.chainid != 31337 && block.chainid != 46630) {
            revert FaucetDisabledOnMainnet();
        }
        if (to == address(0)) revert ZeroAddress();
        _mint(to, amount);
    }
}
