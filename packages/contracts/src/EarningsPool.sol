// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {
    IKyroPool,
    IPoolFactory,
    ITierRegistry,
    IRewardsManager,
    PoolState,
    Outcome
} from "./interfaces/IKyroInterfaces.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title EarningsPool
/// @notice EIP-1167 cloneable USDC parimutuel earnings prediction pool.
/// @dev claimPayout/claimRefund and their *For variants are NEVER paused.
contract EarningsPool is Initializable, ReentrancyGuardUpgradeable, IKyroPool {
    using SafeERC20 for IERC20;

    uint256 public constant MIN_BET = 5e6; // 5 USDC
    uint256 public constant MIN_SIDE_TOTAL = 50e6; // 50 USDC
    uint256 public constant MAX_FEE_BPS = 300; // 3% hard cap
    uint256 public constant CREATOR_FEE_SHARE_BPS = 2_000; // 20% of protocol fee
    uint256 public constant STALE_CANCEL_DELAY = 7 days;

    string public ticker;
    string public company;
    string public sector;
    uint256 public override reportTime;
    uint256 public lockTime;
    uint256 public publicOpenTime;
    string public dataSource;
    string public consensusEps;

    IERC20 private _settlementToken;
    uint256 public protocolFeeBps;

    address public factory;
    address public registry;
    address public rewardsManager;
    address public resolutionModule;
    address public treasury;
    address public creator;
    bool public isCommunityCreated;

    uint256 public beatTotal;
    uint256 public missTotal;
    uint256 public seedBeatTotal;
    uint256 public seedMissTotal;
    bool public seedClaimed;

    uint256 public totalDeposits;
    uint256 public totalPayouts;
    uint256 public totalFees;

    PoolState public override state;
    Outcome public override outcome;

    mapping(address => uint256) public override userBeat;
    mapping(address => uint256) public override userMiss;
    mapping(address => bool) public override claimed;

    error ZeroAddress();
    error InvalidFee();
    error InvalidTimes();
    error BettingPaused();
    error PoolNotOpen();
    error PoolPastLockTime();
    error PoolNotLockable();
    error BelowMinBet();
    error ExceedsMaxBet();
    error EarlyAccessRequired();
    error Unauthorized();
    error InvalidState();
    error NothingToClaim();
    error AlreadyClaimed();
    error NotStaleYet();
    error ZeroAmount();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(PoolInitParams calldata p) external initializer {
        if (
            p.settlementToken == address(0) || p.factory == address(0) || p.registry == address(0)
                || p.rewardsManager == address(0) || p.resolutionModule == address(0) || p.treasury == address(0)
        ) {
            revert ZeroAddress();
        }
        if (p.protocolFeeBps > MAX_FEE_BPS) revert InvalidFee();
        if (p.lockTime > p.reportTime) revert InvalidTimes();

        __ReentrancyGuard_init();

        ticker = p.ticker;
        company = p.company;
        sector = p.sector;
        reportTime = p.reportTime;
        lockTime = p.lockTime;
        publicOpenTime = p.publicOpenTime;
        dataSource = p.dataSource;
        consensusEps = p.consensusEps;

        _settlementToken = IERC20(p.settlementToken);
        protocolFeeBps = p.protocolFeeBps;
        factory = p.factory;
        registry = p.registry;
        rewardsManager = p.rewardsManager;
        resolutionModule = p.resolutionModule;
        treasury = p.treasury;
        creator = p.creator;
        isCommunityCreated = p.isCommunityCreated;
        state = PoolState.Open;
        outcome = Outcome.None;
    }

    function settlementToken() external view override returns (address) {
        return address(_settlementToken);
    }

    function isTokenPool() external pure override returns (bool) {
        return false;
    }

    function placeBet(bool isBeat, uint256 amount) external nonReentrant {
        _placeBetFor(msg.sender, isBeat, amount);
    }

    function placeBetFor(address bettor, bool isBeat, uint256 amount) external override nonReentrant {
        _placeBetFor(bettor, isBeat, amount);
    }

    function _placeBetFor(address bettor, bool isBeat, uint256 amount) private {
        if (bettor == address(0)) revert ZeroAddress();
        if (IPoolFactory(factory).bettingPaused()) revert BettingPaused();
        if (state != PoolState.Open) revert PoolNotOpen();
        if (block.timestamp >= lockTime) revert PoolPastLockTime();
        if (amount < MIN_BET) revert BelowMinBet();

        (uint8 tier,) = ITierRegistry(registry).getEffectiveTier(bettor);
        ITierRegistry.TierConfig memory cfg = ITierRegistry(registry).getTierConfig(tier);

        if (block.timestamp < publicOpenTime && (publicOpenTime - block.timestamp) > cfg.earlyAccessSeconds) {
            revert EarlyAccessRequired();
        }

        uint256 newUserTotal = userBeat[bettor] + userMiss[bettor] + amount;
        if (newUserTotal > cfg.maxBetUsdc) revert ExceedsMaxBet();

        _settlementToken.safeTransferFrom(msg.sender, address(this), amount);

        if (isBeat) {
            userBeat[bettor] += amount;
            beatTotal += amount;
        } else {
            userMiss[bettor] += amount;
            missTotal += amount;
        }
        totalDeposits += amount;

        ITierRegistry(registry).recordWager(bettor, amount);

        emit KyroEvents.BetPlaced(address(this), bettor, isBeat, amount, beatTotal, missTotal);
    }

    /// @notice Adds house/treasury seed liquidity without affecting any user's tier volume.
    function seedPool(uint256 beatAmt, uint256 missAmt) external override nonReentrant {
        if (msg.sender != treasury && msg.sender != factory) revert Unauthorized();
        if (state != PoolState.Open) revert PoolNotOpen();
        uint256 total = beatAmt + missAmt;
        if (total == 0) revert ZeroAmount();

        _settlementToken.safeTransferFrom(msg.sender, address(this), total);

        seedBeatTotal += beatAmt;
        seedMissTotal += missAmt;
        beatTotal += beatAmt;
        missTotal += missAmt;
        totalDeposits += total;
    }

    /// @notice Permissionlessly locks the pool at or after lockTime. Cancels with 0 fee if either side < MIN_SIDE_TOTAL.
    function lockPool() external override nonReentrant {
        if (state != PoolState.Open) revert InvalidState();
        if (block.timestamp < lockTime) revert PoolNotLockable();

        if (beatTotal < MIN_SIDE_TOTAL || missTotal < MIN_SIDE_TOTAL) {
            state = PoolState.Cancelled;
            emit KyroEvents.PoolCancelled(address(this), "Minimum side liquidity not met");
            IPoolFactory(factory).onPoolSettled(address(this), true);
        } else {
            state = PoolState.Locked;
            emit KyroEvents.PoolLocked(address(this), beatTotal, missTotal);
        }
    }

    function markResolving(bool) external override {
        if (msg.sender != resolutionModule) revert Unauthorized();
        if (state != PoolState.Locked) revert InvalidState();
        state = PoolState.Resolving;
    }

    function finalizeSettled(bool finalBeat) external override {
        if (msg.sender != resolutionModule) revert Unauthorized();
        if (state != PoolState.Resolving) revert InvalidState();

        uint256 winningTotal = finalBeat ? beatTotal : missTotal;
        uint256 losingTotal = finalBeat ? missTotal : beatTotal;

        if (winningTotal == 0) {
            state = PoolState.Cancelled;
            outcome = Outcome.None;
            emit KyroEvents.PoolCancelled(address(this), "No winning side liquidity");
            return;
        }

        state = PoolState.Settled;
        outcome = finalBeat ? Outcome.Beat : Outcome.Miss;
        emit KyroEvents.PoolSettled(address(this), finalBeat, winningTotal, losingTotal);
    }

    function markCancelled(string calldata reason) external override {
        if (msg.sender != resolutionModule) revert Unauthorized();
        if (state == PoolState.Settled || state == PoolState.Cancelled) revert InvalidState();
        state = PoolState.Cancelled;
        outcome = Outcome.None;
        emit KyroEvents.PoolCancelled(address(this), reason);
    }

    /// @notice Permissionlessly cancels a stale pool if still Open or Locked at reportTime + 7 days.
    function cancelStalePool() external override nonReentrant {
        if (state != PoolState.Open && state != PoolState.Locked) revert InvalidState();
        if (block.timestamp < reportTime + STALE_CANCEL_DELAY) revert NotStaleYet();

        state = PoolState.Cancelled;
        outcome = Outcome.None;
        emit KyroEvents.PoolCancelled(address(this), "Stale unresolved pool");
        IPoolFactory(factory).onPoolSettled(address(this), true);
    }

    /// @notice Claims winning payout (stake + net profit). NEVER paused.
    function claimPayout() external override nonReentrant {
        _claimPayoutFor(msg.sender);
    }

    /// @notice Permissionlessly triggers payout claim delivered strictly to `user` (used by EntryRouter.claimAll).
    function claimPayoutFor(address user) external override nonReentrant {
        _claimPayoutFor(user);
    }

    function _claimPayoutFor(address user) private {
        if (state != PoolState.Settled) revert InvalidState();
        if (claimed[user]) revert AlreadyClaimed();

        bool winBeat = outcome == Outcome.Beat;
        uint256 stake = winBeat ? userBeat[user] : userMiss[user];
        if (stake == 0) revert NothingToClaim();

        claimed[user] = true;

        uint256 winningTotal = winBeat ? beatTotal : missTotal;
        uint256 losingTotal = winBeat ? missTotal : beatTotal;
        uint256 grossProfit = Math.mulDiv(stake, losingTotal, winningTotal);

        (uint8 tier,) = ITierRegistry(registry).getEffectiveTier(user);
        uint256 tierDiscountBps = ITierRegistry(registry).getTierConfig(tier).feeDiscountBps;
        uint256 effectiveFeeBps = Math.mulDiv(protocolFeeBps, 10_000 - tierDiscountBps, 10_000);
        uint256 fee = Math.mulDiv(grossProfit, effectiveFeeBps, 10_000);
        uint256 netProfit = grossProfit - fee;
        uint256 payout = stake + netProfit;

        totalPayouts += payout;
        totalFees += fee;

        if (fee > 0) {
            if (isCommunityCreated && creator != address(0)) {
                uint256 creatorFee = Math.mulDiv(fee, CREATOR_FEE_SHARE_BPS, 10_000);
                uint256 treasuryFee = fee - creatorFee;
                if (creatorFee > 0) {
                    _settlementToken.safeTransfer(creator, creatorFee);
                }
                if (treasuryFee > 0) {
                    _settlementToken.safeTransfer(treasury, treasuryFee);
                }
            } else {
                _settlementToken.safeTransfer(treasury, fee);
            }
        }

        _settlementToken.safeTransfer(user, payout);

        IRewardsManager(rewardsManager).recordWin(address(this), user, netProfit);

        emit KyroEvents.PayoutClaimed(address(this), user, payout, fee, false);
    }

    /// @notice Claims full stake refund with 0 fee when pool is Cancelled. NEVER paused.
    function claimRefund() external override nonReentrant {
        _claimRefundFor(msg.sender);
    }

    /// @notice Permissionlessly triggers refund delivered strictly to `user` (used by EntryRouter.claimAll).
    function claimRefundFor(address user) external override nonReentrant {
        _claimRefundFor(user);
    }

    function _claimRefundFor(address user) private {
        if (state != PoolState.Cancelled) revert InvalidState();
        if (claimed[user]) revert AlreadyClaimed();

        uint256 total = userBeat[user] + userMiss[user];
        if (total == 0) revert NothingToClaim();

        claimed[user] = true;
        totalPayouts += total;

        _settlementToken.safeTransfer(user, total);
        ITierRegistry(registry).subtractRefundedWager(user, total);

        emit KyroEvents.PayoutClaimed(address(this), user, total, 0, true);
    }

    /// @notice Returns Treasury seed liquidity (plus proportional profit if winning side, 0 fee).
    function claimSeed() external nonReentrant {
        if (seedClaimed) revert AlreadyClaimed();
        uint256 seedTotal = seedBeatTotal + seedMissTotal;
        if (seedTotal == 0) revert NothingToClaim();

        uint256 payout;
        if (state == PoolState.Cancelled) {
            payout = seedTotal;
        } else if (state == PoolState.Settled) {
            bool winBeat = outcome == Outcome.Beat;
            uint256 seedStake = winBeat ? seedBeatTotal : seedMissTotal;
            if (seedStake == 0) revert NothingToClaim();
            uint256 winningTotal = winBeat ? beatTotal : missTotal;
            uint256 losingTotal = winBeat ? missTotal : beatTotal;
            payout = seedStake + Math.mulDiv(seedStake, losingTotal, winningTotal);
        } else {
            revert InvalidState();
        }

        seedClaimed = true;
        totalPayouts += payout;
        _settlementToken.safeTransfer(treasury, payout);
    }

    /// @notice Live payout estimate per 1 USDC (`1e6`) stake on the chosen side at base protocol fee.
    function quotePayoutPerUsdc(bool isBeat) external view returns (uint256) {
        return _quotePayoutPerUnit(isBeat, 0);
    }

    /// @notice Live payout estimate per 1 USDC (`1e6`) stake applying `user`'s tier fee discount.
    function quotePayoutPerUsdcFor(bool isBeat, address user) external view returns (uint256) {
        (uint8 tier,) = ITierRegistry(registry).getEffectiveTier(user);
        uint256 discountBps = ITierRegistry(registry).getTierConfig(tier).feeDiscountBps;
        return _quotePayoutPerUnit(isBeat, discountBps);
    }

    function _quotePayoutPerUnit(bool isBeat, uint256 tierDiscountBps) private view returns (uint256) {
        uint256 unit = 1e6;
        uint256 side = isBeat ? beatTotal : missTotal;
        uint256 other = isBeat ? missTotal : beatTotal;
        if (other == 0) return unit;

        uint256 grossProfit = Math.mulDiv(unit, other, side + unit);
        uint256 effectiveFeeBps = Math.mulDiv(protocolFeeBps, 10_000 - tierDiscountBps, 10_000);
        uint256 fee = Math.mulDiv(grossProfit, effectiveFeeBps, 10_000);
        return unit + grossProfit - fee;
    }

    function getPoolSummary() external view override returns (PoolSummary memory) {
        return PoolSummary({
            pool: address(this),
            ticker: ticker,
            company: company,
            sector: sector,
            reportTime: reportTime,
            lockTime: lockTime,
            publicOpenTime: publicOpenTime,
            dataSource: dataSource,
            consensusEps: consensusEps,
            settlementToken: address(_settlementToken),
            protocolFeeBps: protocolFeeBps,
            beatTotal: beatTotal,
            missTotal: missTotal,
            boostedPrizePool: 0,
            state: state,
            outcome: outcome,
            isTokenPool: false,
            isCommunityCreated: isCommunityCreated,
            creator: creator
        });
    }
}
