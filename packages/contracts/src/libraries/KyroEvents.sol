// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title KyroEvents
/// @notice Canonical event definitions emitted across the Kyro protocol.
library KyroEvents {
    event PoolCreated(
        address indexed pool,
        string ticker,
        uint256 reportTime,
        uint256 lockTime,
        uint256 publicOpenTime,
        bool isTokenPool,
        address indexed creator
    );

    event BetPlaced(
        address indexed pool,
        address indexed user,
        bool isBeat,
        uint256 amount,
        uint256 newBeatTotal,
        uint256 newMissTotal
    );

    event PoolLocked(
        address indexed pool,
        uint256 beatTotal,
        uint256 missTotal
    );

    event OutcomeProposed(
        address indexed pool,
        bool proposedBeat,
        uint256 disputeDeadline,
        string evidenceUri
    );

    event OutcomeDisputed(
        address indexed pool,
        address indexed challenger,
        uint256 bondAmount,
        string reason
    );

    event PoolSettled(
        address indexed pool,
        bool outcomeBeat,
        uint256 winningTotal,
        uint256 losingTotal
    );

    event PoolCancelled(
        address indexed pool,
        string reason
    );

    event PayoutClaimed(
        address indexed pool,
        address indexed user,
        uint256 amount,
        uint256 fee,
        bool isRefund
    );

    event BonusClaimed(
        address indexed pool,
        address indexed user,
        uint256 kyroAmount,
        bool wasLocked
    );

    event BonusLocked(
        address indexed pool,
        address indexed user,
        uint256 indexed lockId,
        uint256 kyroAmount,
        uint256 unlockTime
    );

    event TierUpgraded(
        address indexed user,
        uint8 oldTier,
        uint8 newTier,
        uint256 lifetimeWagered
    );

    event TierGranted(
        address indexed user,
        uint8 tier,
        address indexed grantedBy,
        string reason,
        uint256 expiresAt
    );

    event TierGrantEnded(
        address indexed user,
        uint8 previousGrantedTier,
        uint8 newEffectiveTier
    );
}
