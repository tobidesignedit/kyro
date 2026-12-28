// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {ERC20Votes} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";

/// @title KyroToken
/// @notice Immutable governance and rewards token ($KYRO) with fixed 100M supply and timestamp-based voting checkpoints.
contract KyroToken is ERC20, ERC20Permit, ERC20Votes {
    uint256 public constant MAX_SUPPLY = 100_000_000e18;

    error ZeroReceiver();

    constructor(address initialReceiver) ERC20("Kyro", "KYRO") ERC20Permit("Kyro") {
        if (initialReceiver == address(0)) revert ZeroReceiver();
        _mint(initialReceiver, MAX_SUPPLY);
    }

    /// @notice Timestamp clock mode so Governor durations (e.g. 5 days) behave identically on Anvil and Robinhood Chain.
    function clock() public view override returns (uint48) {
        return uint48(block.timestamp);
    }

    // solhint-disable-next-line func-name-mixedcase
    function CLOCK_MODE() public pure override returns (string memory) {
        return "mode=timestamp";
    }

    function _update(address from, address to, uint256 value) internal override(ERC20, ERC20Votes) {
        super._update(from, to, value);
    }

    function nonces(address owner) public view override(ERC20Permit, Nonces) returns (uint256) {
        return super.nonces(owner);
    }
}
