// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

/// @title KyroTimelock
/// @notice Timelock controller owning Kyro governance upgrades, fee caps, and treasury allocations (48h in production).
contract KyroTimelock is TimelockController {
    uint256 public constant DEFAULT_MIN_DELAY = 48 hours;

    constructor(
        uint256 minDelay,
        address[] memory proposers,
        address[] memory executors,
        address admin
    ) TimelockController(minDelay, proposers, executors, admin) {}
}
