// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITierBadge {
    function mintOrUpdate(address user, uint8 tier, bool isGranted) external returns (uint256 tokenId);
}

interface ITierRegistry {
    struct TierConfig {
        uint256 thresholdUsdc;
        uint256 bonusBackBps;
        uint256 feeDiscountBps;
        uint256 maxBetUsdc;
        uint256 earlyAccessSeconds;
    }

    struct UserTierInfo {
        uint8 earnedTier;
        uint8 grantedTier;
        uint8 effectiveTier;
        bool isGranted;
        uint256 lifetimeWagered;
        uint256 grantedExpiresAt;
        string grantedReason;
        address grantedBy;
    }

    function registerPool(address pool) external;
    function recordWager(address user, uint256 usdcAmount) external;
    function subtractRefundedWager(address user, uint256 usdcAmount) external;
    function getEffectiveTier(address user) external view returns (uint8 tier, bool isGranted);
    function getTierConfig(uint8 tier) external view returns (TierConfig memory);
    function getUserTierInfo(address user) external view returns (UserTierInfo memory);
}

interface IConvictionLock {
    struct LockPosition {
        uint256 lockId;
        uint256 amount;
        uint256 unlockTime;
        bool unlocked;
    }

    function getActiveMultiplierBps(address user) external view returns (uint256);
    function getUserLocks(address user) external view returns (LockPosition[] memory);
}

interface IRewardsManager {
    struct PendingBonus {
        address pool;
        uint256 profitKyro;
        uint256 baseBonusKyro;
        uint256 convictionBonusKyro;
        bool claimed;
        bool locked;
    }

    struct BonusLock {
        uint256 lockId;
        address pool;
        uint256 kyroAmount;
        uint256 unlockTime;
        bool claimed;
    }

    function kyroPerUsdc() external view returns (uint256);
    function registerPool(address pool) external;
    function recordWin(address pool, address user, uint256 netProfitUsdc) external;
    function getPendingBonus(address pool, address user) external view returns (PendingBonus memory);
    function getUserPendingPools(address user) external view returns (address[] memory);
    function getUserBonusLocks(address user) external view returns (BonusLock[] memory);
}

interface ITreasury {
    function disburseKyro(address to, uint256 amount) external;
    function seedEarningsPool(address pool, uint256 beatAmt, uint256 missAmt) external;
    function fundTokenPoolBoost(address pool, uint256 amount) external;
}

interface IPoolFactory {
    function bettingPaused() external view returns (bool);
    function protocolFeeBps() external view returns (uint256);
    function onPoolSettled(address pool, bool clean) external;
}

enum PoolState {
    Open,
    Locked,
    Resolving,
    Settled,
    Cancelled
}

enum Outcome {
    None,
    Beat,
    Miss
}

interface IKyroPool {
    struct PoolInitParams {
        string ticker;
        string company;
        string sector;
        uint256 reportTime;
        uint256 lockTime;
        uint256 publicOpenTime;
        string dataSource;
        string consensusEps;
        address settlementToken;
        uint256 protocolFeeBps;
        address factory;
        address registry;
        address rewardsManager;
        address resolutionModule;
        address treasury;
        address creator;
        bool isCommunityCreated;
    }

    struct PoolSummary {
        address pool;
        string ticker;
        string company;
        string sector;
        uint256 reportTime;
        uint256 lockTime;
        uint256 publicOpenTime;
        string dataSource;
        string consensusEps;
        address settlementToken;
        uint256 protocolFeeBps;
        uint256 beatTotal;
        uint256 missTotal;
        uint256 boostedPrizePool;
        PoolState state;
        Outcome outcome;
        bool isTokenPool;
        bool isCommunityCreated;
        address creator;
    }

    function state() external view returns (PoolState);
    function outcome() external view returns (Outcome);
    function reportTime() external view returns (uint256);
    function settlementToken() external view returns (address);
    function isTokenPool() external view returns (bool);
    function placeBetFor(address bettor, bool isBeat, uint256 amount) external;
    function seedPool(uint256 beatAmt, uint256 missAmt) external;
    function lockPool() external;
    function markResolving(bool proposedBeat) external;
    function finalizeSettled(bool finalBeat) external;
    function markCancelled(string calldata reason) external;
    function cancelStalePool() external;
    function claimPayout() external;
    function claimPayoutFor(address user) external;
    function claimRefund() external;
    function claimRefundFor(address user) external;
    function userBeat(address user) external view returns (uint256);
    function userMiss(address user) external view returns (uint256);
    function claimed(address user) external view returns (bool);
    function getPoolSummary() external view returns (PoolSummary memory);
}

interface ITokenPool is IKyroPool {
    function fundBoost(uint256 amount) external;
}

interface IResolutionModule {
    function registerPool(address pool) external;
}

interface ISwapRouter {
    function swapExactInputSingle(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address recipient
    ) external returns (uint256 amountOut);

    function swapExactETHForToken(
        address tokenOut,
        uint256 minAmountOut,
        address recipient
    ) external payable returns (uint256 amountOut);
}
