// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {
    ITokenPool,
    IPoolFactory,
    ITierRegistry,
    IRewardsManager,
    PoolState,
    Outcome
} from "./interfaces/IKyroInterfaces.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title TokenPool
/// @notice EIP-1167 cloneable $KYRO-denominated parimutuel pool with optional Treasury-funded prize boost.
/// @dev Boost is distributed pro-rata to winners on settlement and refunded to Treasury if cancelled.
contract TokenPool is Initializable, ReentrancyGuardUpgradeable, ITokenPool {
    using SafeERC20 for IERC20;

    uint256 public constant DEFAULT_MIN_BET = 50e18; // 50 $KYRO
    uint256 public constant DEFAULT_MIN_SIDE_TOTAL = 500e18; // 500 $KYRO
    uint256 public constant MAX_FEE_BPS = 300;
    uint256 public constant CREATOR_FEE_SHARE_BPS = 2_000;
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
    uint256 public minBet;
    uint256 public minSideTotal;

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

    uint256 public boostedPrizePool;
    bool public boostRefunded;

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
        _init(p, DEFAULT_MIN_BET, DEFAULT_MIN_SIDE_TOTAL);
    }

    function initializeWithLimits(PoolInitParams calldata p, uint256 minBet_, uint256 minSideTotal_)
        external
        initializer
    {
        _init(p, minBet_, minSideTotal_);
    }

    function _init(PoolInitParams calldata p, uint256 minBet_, uint256 minSideTotal_) private {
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
        minBet = minBet_;
        minSideTotal = minSideTotal_;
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
        return true;
    }

    /// @notice Funds the extra $KYRO prize pool distributed pro-rata to winners. Refunded to Treasury on cancel.
    function fundBoost(uint256 amount) external override nonReentrant {
        if (msg.sender != treasury && msg.sender != factory) revert Unauthorized();
        if (state != PoolState.Open && state != PoolState.Locked) revert InvalidState();
        if (amount == 0) revert ZeroAmount();

        _settlementToken.safeTransferFrom(msg.sender, address(this), amount);
        boostedPrizePool += amount;
        totalDeposits += amount;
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
        if (amount < minBet) revert BelowMinBet();

        (uint8 tier,) = ITierRegistry(registry).getEffectiveTier(bettor);
        ITierRegistry.TierConfig memory cfg = ITierRegistry(registry).getTierConfig(tier);

        if (block.timestamp < publicOpenTime && (publicOpenTime - block.timestamp) > cfg.earlyAccessSeconds) {
            revert EarlyAccessRequired();
        }

        uint256 kyroPerUsdc = IRewardsManager(rewardsManager).kyroPerUsdc();
        uint256 newUserTotalKyro = userBeat[bettor] + userMiss[bettor] + amount;
        uint256 newUserUsdcEq = kyroPerUsdc > 0 ? Math.mulDiv(newUserTotalKyro, 1e6, kyroPerUsdc) : 0;
        if (newUserUsdcEq > cfg.maxBetUsdc) revert ExceedsMaxBet();

        _settlementToken.safeTransferFrom(msg.sender, address(this), amount);

        if (isBeat) {
            userBeat[bettor] += amount;
            beatTotal += amount;
        } else {
            userMiss[bettor] += amount;
            missTotal += amount;
        }
        totalDeposits += amount;

        uint256 amountUsdcEq = kyroPerUsdc > 0 ? Math.mulDiv(amount, 1e6, kyroPerUsdc) : 0;
        if (amountUsdcEq > 0) {
            ITierRegistry(registry).recordWager(bettor, amountUsdcEq);
        }

        emit KyroEvents.BetPlaced(address(this), bettor, isBeat, amount, beatTotal, missTotal);
    }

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

    function lockPool() external override nonReentrant {
        if (state != PoolState.Open) revert InvalidState();
        if (block.timestamp < lockTime) revert PoolNotLockable();

        if (beatTotal < minSideTotal || missTotal < minSideTotal) {
            _cancelAndRefundBoost("Minimum side liquidity not met");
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

    function finalizeSettled(bool finalBeat) external override nonReentrant {
        if (msg.sender != resolutionModule) revert Unauthorized();
        if (state != PoolState.Resolving) revert InvalidState();

        uint256 winningTotal = finalBeat ? beatTotal : missTotal;
        uint256 losingTotal = finalBeat ? missTotal : beatTotal;

        if (winningTotal == 0) {
            _cancelAndRefundBoost("No winning side liquidity");
            return;
        }

        state = PoolState.Settled;
        outcome = finalBeat ? Outcome.Beat : Outcome.Miss;
        emit KyroEvents.PoolSettled(address(this), finalBeat, winningTotal, losingTotal);
    }

    function markCancelled(string calldata reason) external override nonReentrant {
        if (msg.sender != resolutionModule) revert Unauthorized();
        if (state == PoolState.Settled || state == PoolState.Cancelled) revert InvalidState();
        _cancelAndRefundBoost(reason);
    }

    function cancelStalePool() external override nonReentrant {
        if (state != PoolState.Open && state != PoolState.Locked) revert InvalidState();
        if (block.timestamp < reportTime + STALE_CANCEL_DELAY) revert NotStaleYet();

        _cancelAndRefundBoost("Stale unresolved pool");
        IPoolFactory(factory).onPoolSettled(address(this), true);
    }

    function _cancelAndRefundBoost(string memory reason) private {
        state = PoolState.Cancelled;
        outcome = Outcome.None;

        if (boostedPrizePool > 0 && !boostRefunded) {
            boostRefunded = true;
            uint256 refundAmt = boostedPrizePool;
            totalPayouts += refundAmt;
            _settlementToken.safeTransfer(treasury, refundAmt);
        }

        emit KyroEvents.PoolCancelled(address(this), reason);
    }

    function claimPayout() external override nonReentrant {
        _claimPayoutFor(msg.sender);
    }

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
        uint256 winnerBoost = boostedPrizePool > 0 ? Math.mulDiv(stake, boostedPrizePool, winningTotal) : 0;
        uint256 payout = stake + netProfit + winnerBoost;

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

        uint256 kyroPerUsdc = IRewardsManager(rewardsManager).kyroPerUsdc();
        if (kyroPerUsdc > 0 && netProfit > 0) {
            uint256 netProfitUsdcEq = Math.mulDiv(netProfit, 1e6, kyroPerUsdc);
            if (netProfitUsdcEq > 0) {
                IRewardsManager(rewardsManager).recordWin(address(this), user, netProfitUsdcEq);
            }
        }

        emit KyroEvents.PayoutClaimed(address(this), user, payout, fee, false);
    }

    function claimRefund() external override nonReentrant {
        _claimRefundFor(msg.sender);
    }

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

        uint256 kyroPerUsdc = IRewardsManager(rewardsManager).kyroPerUsdc();
        if (kyroPerUsdc > 0) {
            uint256 totalUsdcEq = Math.mulDiv(total, 1e6, kyroPerUsdc);
            if (totalUsdcEq > 0) {
                ITierRegistry(registry).subtractRefundedWager(user, totalUsdcEq);
            }
        }

        emit KyroEvents.PayoutClaimed(address(this), user, total, 0, true);
    }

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
            uint256 boostShare = boostedPrizePool > 0 ? Math.mulDiv(seedStake, boostedPrizePool, winningTotal) : 0;
            payout = seedStake + Math.mulDiv(seedStake, losingTotal, winningTotal) + boostShare;
        } else {
            revert InvalidState();
        }

        seedClaimed = true;
        totalPayouts += payout;
        _settlementToken.safeTransfer(treasury, payout);
    }

    function quotePayoutPerKyro(bool isBeat) external view returns (uint256) {
        uint256 unit = 1e18;
        uint256 side = isBeat ? beatTotal : missTotal;
        uint256 other = isBeat ? missTotal : beatTotal;
        uint256 boostPart = Math.mulDiv(unit, boostedPrizePool, side + unit);
        if (other == 0) return unit + boostPart;

        uint256 grossProfit = Math.mulDiv(unit, other, side + unit);
        uint256 fee = Math.mulDiv(grossProfit, protocolFeeBps, 10_000);
        return unit + grossProfit - fee + boostPart;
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
            boostedPrizePool: boostedPrizePool,
            state: state,
            outcome: outcome,
            isTokenPool: true,
            isCommunityCreated: isCommunityCreated,
            creator: creator
        });
    }
}
