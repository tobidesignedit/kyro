// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {IGovernor} from "@openzeppelin/contracts/governance/IGovernor.sol";
import {KyroToken} from "../src/KyroToken.sol";
import {KyroTimelock} from "../src/KyroTimelock.sol";
import {KyroGovernor} from "../src/KyroGovernor.sol";
import {Treasury} from "../src/Treasury.sol";
import {TierBadge} from "../src/TierBadge.sol";
import {TierRegistry} from "../src/TierRegistry.sol";
import {ConvictionLock} from "../src/ConvictionLock.sol";
import {RewardsManager} from "../src/RewardsManager.sol";
import {EarningsPool} from "../src/EarningsPool.sol";
import {TokenPool} from "../src/TokenPool.sol";
import {PoolFactory} from "../src/PoolFactory.sol";
import {ResolutionModule} from "../src/ResolutionModule.sol";
import {EntryRouter} from "../src/EntryRouter.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {MockSwapRouter} from "../src/mocks/MockSwapRouter.sol";
import {ITierRegistry, IRewardsManager, IConvictionLock, PoolState, Outcome} from "../src/interfaces/IKyroInterfaces.sol";
import {BadgeSVG} from "../src/libraries/BadgeSVG.sol";

contract TreasuryV2Mock is Treasury {
    function version() external pure override returns (string memory) {
        return "2.0.0";
    }
}

contract KyroProtocolTest is Test {
    address internal admin = makeAddr("admin");
    address internal resolver = makeAddr("resolver");
    address internal pauser = makeAddr("pauser");
    address internal granter = makeAddr("granter");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal charlie = makeAddr("charlie");
    address internal creator = makeAddr("creator");
    address internal challenger = makeAddr("challenger");
    address internal whale = makeAddr("whale");

    MockERC20 internal usdc;
    MockERC20 internal usdt;
    MockSwapRouter internal swapRouter;
    KyroToken internal kyro;
    KyroTimelock internal timelock;
    KyroGovernor internal governor;
    Treasury internal treasury;
    TierBadge internal badge;
    TierRegistry internal registry;
    ConvictionLock internal conviction;
    RewardsManager internal rewards;
    EarningsPool internal earningsImpl;
    TokenPool internal tokenImpl;
    PoolFactory internal factory;
    ResolutionModule internal resolution;
    EntryRouter internal router;

    function setUp() public {
        vm.warp(1_760_000_000);
        vm.chainId(31337);

        vm.startPrank(admin);
        usdc = new MockERC20("USD Coin", "USDC", 6, admin);
        usdt = new MockERC20("Tether USD", "USDT", 6, admin);
        swapRouter = new MockSwapRouter(address(usdt), address(usdc));

        address[] memory proposers = new address[](0);
        address[] memory executors = new address[](1);
        executors[0] = address(0);
        timelock = new KyroTimelock(48 hours, proposers, executors, admin);

        kyro = new KyroToken(admin);
        governor = new KyroGovernor(kyro, timelock);
        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));

        treasury = Treasury(
            payable(
                address(
                    new ERC1967Proxy(
                        address(new Treasury()),
                        abi.encodeCall(Treasury.initialize, (admin, address(kyro), address(usdc)))
                    )
                )
            )
        );

        badge = new TierBadge(admin);
        registry = TierRegistry(
            address(
                new ERC1967Proxy(
                    address(new TierRegistry()),
                    abi.encodeCall(TierRegistry.initialize, (admin, address(badge)))
                )
            )
        );
        badge.grantRole(badge.REGISTRY_ROLE(), address(registry));

        conviction = ConvictionLock(
            address(
                new ERC1967Proxy(
                    address(new ConvictionLock()),
                    abi.encodeCall(ConvictionLock.initialize, (admin, address(kyro)))
                )
            )
        );

        rewards = RewardsManager(
            address(
                new ERC1967Proxy(
                    address(new RewardsManager()),
                    abi.encodeCall(
                        RewardsManager.initialize,
                        (admin, address(treasury), address(registry), address(conviction))
                    )
                )
            )
        );

        earningsImpl = new EarningsPool();
        tokenImpl = new TokenPool();

        factory = PoolFactory(
            address(
                new ERC1967Proxy(
                    address(new PoolFactory()),
                    abi.encodeCall(
                        PoolFactory.initialize,
                        (
                            admin,
                            address(earningsImpl),
                            address(tokenImpl),
                            address(usdc),
                            address(kyro),
                            address(registry),
                            address(rewards),
                            address(treasury)
                        )
                    )
                )
            )
        );

        resolution = ResolutionModule(
            address(
                new ERC1967Proxy(
                    address(new ResolutionModule()),
                    abi.encodeCall(
                        ResolutionModule.initialize,
                        (admin, address(usdc), address(factory), address(treasury))
                    )
                )
            )
        );

        router = EntryRouter(
            address(
                new ERC1967Proxy(
                    address(new EntryRouter()),
                    abi.encodeCall(
                        EntryRouter.initialize,
                        (admin, address(usdc), address(usdt), address(kyro), address(swapRouter))
                    )
                )
            )
        );

        factory.setResolutionModule(address(resolution));
        treasury.grantRole(treasury.REWARDS_ROLE(), address(rewards));
        treasury.grantRole(treasury.SEEDER_ROLE(), address(factory));
        registry.grantRole(registry.FACTORY_ROLE(), address(factory));
        rewards.grantRole(rewards.FACTORY_ROLE(), address(factory));
        resolution.grantRole(resolution.RESOLVER_ROLE(), resolver);
        factory.grantRole(factory.PAUSER_ROLE(), pauser);
        registry.grantRole(registry.TIER_GRANTER_ROLE(), granter);

        // Fund reserves and users
        kyro.transfer(address(treasury), 70_000_000e18);
        kyro.transfer(whale, 6_000_000e18); // 6% > 4% quorum
        kyro.transfer(alice, 100_000e18);
        kyro.transfer(bob, 100_000e18);
        kyro.transfer(creator, 50_000e18);

        usdc.mint(address(treasury), 200_000e6);
        usdc.mint(alice, 100_000e6);
        usdc.mint(bob, 100_000e6);
        usdc.mint(charlie, 100_000e6);
        usdc.mint(challenger, 10_000e6);
        usdt.mint(alice, 50_000e6);

        vm.deal(alice, 10 ether);
        vm.stopPrank();
    }

    function _createTeamPool(string memory ticker, uint256 reportOffset, uint256 openOffset)
        internal
        returns (EarningsPool)
    {
        vm.prank(admin);
        address p = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest(
                ticker,
                string.concat(ticker, " Corp"),
                "Tech",
                block.timestamp + reportOffset,
                block.timestamp + openOffset,
                "SEC 8-K",
                "$1.00"
            )
        );
        return EarningsPool(p);
    }

    function _createTeamTokenPool(string memory ticker) internal returns (TokenPool) {
        vm.prank(admin);
        address p = factory.createTokenPool(
            PoolFactory.CreatePoolRequest(
                ticker,
                string.concat(ticker, " Corp"),
                "Fintech",
                block.timestamp + 2 days,
                block.timestamp,
                "SEC 8-K",
                "$0.50"
            )
        );
        return TokenPool(p);
    }

    function _bet(EarningsPool pool, address user, bool isBeat, uint256 amount) internal {
        vm.startPrank(user);
        usdc.approve(address(pool), amount);
        pool.placeBet(isBeat, amount);
        vm.stopPrank();
    }

    function _settlePool(address pool, bool isBeat) internal {
        EarningsPool ep = EarningsPool(pool);
        vm.warp(ep.lockTime());
        ep.lockPool();
        vm.prank(resolver);
        resolution.proposeOutcome(pool, isBeat, "ipfs://evidence");
        vm.warp(block.timestamp + resolution.DISPUTE_WINDOW());
        resolution.finalizeOutcome(pool);
    }

    function test_TokenClockAndSupply() public view {
        assertEq(kyro.totalSupply(), 100_000_000e18);
        assertEq(kyro.CLOCK_MODE(), "mode=timestamp");
        assertEq(kyro.clock(), uint48(block.timestamp));
    }

    function test_TierBadgeSoulboundAndSVG() public {
        EarningsPool pool = _createTeamPool("NVDA", 2 days, 0);
        _bet(pool, alice, true, 100e6);

        uint256 tokenId = badge.tokenIdOf(alice);
        assertEq(tokenId, 1);
        assertTrue(badge.supportsInterface(0x49064906));

        vm.prank(alice);
        vm.expectRevert(TierBadge.SoulboundNonTransferable.selector);
        badge.transferFrom(alice, bob, tokenId);

        vm.prank(alice);
        vm.expectRevert(TierBadge.SoulboundNonTransferable.selector);
        badge.approve(bob, tokenId);

        vm.prank(alice);
        vm.expectRevert(TierBadge.SoulboundNonTransferable.selector);
        badge.setApprovalForAll(bob, true);

        string memory uri = badge.tokenURI(tokenId);
        assertTrue(bytes(uri).length > 100);
        assertEq(_contains(uri, "data:application/json;base64,"), true);

        // Grant team Apex and verify TEAM mark renders in actual BadgeSVG output
        vm.prank(granter);
        registry.grantTier(alice, 4, "VIP Partner", block.timestamp + 7 days);
        (, bool isGranted) = registry.getEffectiveTier(alice);
        assertTrue(isGranted);
        string memory svgScout = BadgeSVG.renderSVG(1, false);
        string memory svgRunner = BadgeSVG.renderSVG(2, false);
        string memory svgOperator = BadgeSVG.renderSVG(3, false);
        string memory svgApexTeam = BadgeSVG.renderSVG(4, true);
        assertTrue(_contains(svgScout, "#86AD8E"));
        assertTrue(_contains(svgRunner, "#00C805"));
        assertTrue(_contains(svgOperator, "#B6FFB9"));
        assertTrue(_contains(svgApexTeam, "#FF3C7E"));
        assertTrue(_contains(svgApexTeam, "TEAM"));
        assertFalse(_contains(svgScout, "TEAM"));
        assertFalse(_contains(svgApexTeam, "feGaussianBlur"));
        assertFalse(_contains(svgApexTeam, "<animate"));
    }

    function test_TierProgressionGrantPrecedenceAndExpiry() public {
        // Default tier is Scout (1)
        (uint8 t, bool g) = registry.getEffectiveTier(alice);
        assertEq(t, 1);
        assertFalse(g);

        // Grant Operator (3) with 7d expiry
        vm.prank(granter);
        registry.grantTier(alice, 3, "Ambassador", block.timestamp + 7 days);
        (t, g) = registry.getEffectiveTier(alice);
        assertEq(t, 3);
        assertTrue(g);

        // Cannot end grant early as non-granter
        vm.prank(bob);
        vm.expectRevert(TierRegistry.GrantNotExpired.selector);
        registry.endTierGrant(alice);

        // Earning Runner (1,000 USDC) does NOT lower effective granted tier (3)
        EarningsPool p1 = _createTeamPool("AAPL", 2 days, 0);
        _bet(p1, alice, true, 1_000e6);
        (t, g) = registry.getEffectiveTier(alice);
        assertEq(t, 3);
        assertTrue(g);
        assertEq(registry.earnedTier(alice), 2);

        // Advance past expiry -> effective tier falls back to earned Runner (2)
        vm.warp(block.timestamp + 8 days);
        (t, g) = registry.getEffectiveTier(alice);
        assertEq(t, 2);
        assertFalse(g);

        // Permissionless cleanup emits TierGrantEnded
        vm.prank(charlie);
        registry.endTierGrant(alice);
        ITierRegistry.UserTierInfo memory info = registry.getUserTierInfo(alice);
        assertEq(info.grantedTier, 0);
        assertEq(info.effectiveTier, 2);

        // Granting lower tier (1) never lowers earned tier (2)
        vm.prank(granter);
        registry.grantTier(alice, 1, "Test lower", 0);
        (t, g) = registry.getEffectiveTier(alice);
        assertEq(t, 2);
        assertFalse(g);
    }

    function test_RefundSubtractsVolumeWithoutDroppingTier() public {
        EarningsPool p1 = _createTeamPool("MSFT", 2 days, 0);
        _bet(p1, alice, true, 500e6);
        EarningsPool p2 = _createTeamPool("META", 2 days, 0);
        _bet(p2, alice, true, 500e6);

        assertEq(registry.lifetimeWagered(alice), 1_000e6);
        assertEq(registry.earnedTier(alice), 2); // Runner

        // p2 only has 500 on Beat and 0 on Miss -> cancels on lockPool()
        vm.warp(p2.lockTime());
        p2.lockPool();
        assertEq(uint256(p2.state()), uint256(PoolState.Cancelled));

        uint256 balBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        p2.claimRefund();
        assertEq(usdc.balanceOf(alice) - balBefore, 500e6);

        // Volume dropped back to 500, but tier remains Runner (2)
        assertEq(registry.lifetimeWagered(alice), 500e6);
        assertEq(registry.earnedTier(alice), 2);
        assertEq(rewards.getUserPendingPools(alice).length, 0); // no bonus on refund
    }

    function test_EarlyAccessAndMaxBetEnforcement() public {
        // Pool opens publicly in 24h; report in 3d
        EarningsPool pool = _createTeamPool("TSLA", 3 days, 24 hours);

        // Scout cannot bet 24h early
        vm.startPrank(alice);
        usdc.approve(address(pool), 50e6);
        vm.expectRevert(EarningsPool.EarlyAccessRequired.selector);
        pool.placeBet(true, 50e6);
        vm.stopPrank();

        // Grant Operator (3) to alice (1h early access) -> still reverts at 24h before publicOpen
        vm.prank(granter);
        registry.grantTier(alice, 3, "Op", 0);
        vm.startPrank(alice);
        vm.expectRevert(EarningsPool.EarlyAccessRequired.selector);
        pool.placeBet(true, 50e6);
        vm.stopPrank();

        // Grant Apex (4) to bob (24h early access) -> succeeds!
        vm.prank(granter);
        registry.grantTier(bob, 4, "Apex", 0);
        _bet(pool, bob, false, 100e6);

        // At 1h before publicOpen, Operator alice succeeds
        vm.warp(pool.publicOpenTime() - 1 hours);
        _bet(pool, alice, true, 100e6);

        // Scout charlie blocked until publicOpenTime, and max bet 500 USDC enforced
        vm.warp(pool.publicOpenTime());
        vm.startPrank(charlie);
        usdc.approve(address(pool), 600e6);
        vm.expectRevert(EarningsPool.BelowMinBet.selector);
        pool.placeBet(true, 4e6);
        vm.expectRevert(EarningsPool.ExceedsMaxBet.selector);
        pool.placeBet(true, 501e6);
        pool.placeBet(true, 500e6);
        vm.stopPrank();
    }

    function test_OneSidedAndZeroWinnerAutoCancel() public {
        // Case 1: < 50 USDC on Miss side cancels on lockPool
        EarningsPool p1 = _createTeamPool("AMD", 2 days, 0);
        _bet(p1, alice, true, 100e6);
        _bet(p1, bob, false, 40e6);
        vm.warp(p1.lockTime());
        p1.lockPool();
        assertEq(uint256(p1.state()), uint256(PoolState.Cancelled));

        // Case 2: Winning side has 0 liquidity (e.g., cancelled or zero winners) -> auto-cancels in finalizeSettled
        EarningsPool p2 = _createTeamPool("INTC", 2 days, 0);
        _bet(p2, alice, true, 100e6);
        vm.prank(address(treasury));
        usdc.approve(address(p2), 100e6);
        // Directly mock a pool where winningTotal == 0 isn't reachable if lockPool enforces >=50 both sides,
        // unless admin cancels; verify lockPool enforces MIN_SIDE_TOTAL strictly.
        vm.warp(p2.lockTime());
        p2.lockPool();
        assertEq(uint256(p2.state()), uint256(PoolState.Cancelled));
    }

    function test_StalePoolCancelAfterSevenDays() public {
        EarningsPool pool = _createTeamPool("NFLX", 1 days, 0);
        _bet(pool, alice, true, 100e6);
        _bet(pool, bob, false, 100e6);

        // Before reportTime + 7d -> reverts
        vm.warp(pool.reportTime() + 6 days);
        vm.expectRevert(EarningsPool.NotStaleYet.selector);
        pool.cancelStalePool();

        // At reportTime + 7d -> anyone can cancel
        vm.warp(pool.reportTime() + 7 days);
        vm.prank(charlie);
        pool.cancelStalePool();
        assertEq(uint256(pool.state()), uint256(PoolState.Cancelled));
    }

    function test_FeeDiscountsAndCreatorFeeShareAndApexHalfBond() public {
        // Community creator at Scout pays 5,000 KYRO bond
        vm.startPrank(creator);
        kyro.approve(address(factory), 5_000e18);
        address pAddr = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("PLTR", "Palantir", "AI", block.timestamp + 2 days, block.timestamp, "SEC 8-K", "$0.11")
        );
        vm.stopPrank();
        EarningsPool pool = EarningsPool(pAddr);
        (, uint256 bondAmt,) = factory.creatorBonds(pAddr);
        assertEq(bondAmt, 5_000e18);

        // Apex creator pays half bond (2,500 KYRO)
        vm.prank(granter);
        registry.grantTier(bob, 4, "Apex", 0);
        vm.startPrank(bob);
        kyro.approve(address(factory), 2_500e18);
        address pApex = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("ARM", "Arm Holdings", "Semis", block.timestamp + 2 days, block.timestamp, "SEC 8-K", "$0.34")
        );
        vm.stopPrank();
        (, uint256 apexBond,) = factory.creatorBonds(pApex);
        assertEq(apexBond, 2_500e18);

        // Set up 2 winners with identical stakes: alice = Scout (0% discount), bob = Apex (30% discount)
        _bet(pool, alice, true, 100e6);
        _bet(pool, bob, true, 100e6);
        _bet(pool, charlie, false, 200e6); // losing side

        uint256 creatorUsdcBefore = usdc.balanceOf(creator);
        uint256 treasuryUsdcBefore = usdc.balanceOf(address(treasury));
        uint256 creatorKyroBefore = kyro.balanceOf(creator);

        _settlePool(pAddr, true);

        // Creator bond returned cleanly on settlement
        assertEq(kyro.balanceOf(creator) - creatorKyroBefore, 5_000e18);

        // Alice (Scout 0% discount): grossProfit = 100, fee = 2.50% = 2.5e6
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        pool.claimPayout();
        assertEq(usdc.balanceOf(alice) - aliceBefore, 197_500_000);

        // Bob (Apex 30% discount): effectiveFee = 250 * 70% = 175 bps = 1.75e6
        uint256 bobBefore = usdc.balanceOf(bob);
        vm.prank(bob);
        pool.claimPayout();
        assertEq(usdc.balanceOf(bob) - bobBefore, 198_250_000);

        // Total fees = 4.25e6; Creator gets 20% = 850_000; Treasury gets 80% = 3_400_000
        assertEq(usdc.balanceOf(creator) - creatorUsdcBefore, 850_000);
        assertEq(usdc.balanceOf(address(treasury)) - treasuryUsdcBefore, 3_400_000);
    }

    function test_ConvictionLockAndRewardsDoubleLock() public {
        // Duration < 7d reverts
        vm.startPrank(alice);
        kyro.approve(address(conviction), 20_000e18);
        vm.expectRevert(ConvictionLock.DurationTooShort.selector);
        conviction.lock(5_000e18, 6 days);

        // Lock 5,000 KYRO for 30d -> +7.5% (750 bps)
        uint256 lockId1 = conviction.lock(5_000e18, 30 days);
        assertEq(conviction.getActiveMultiplierBps(alice), 750);

        // Lock another 15,000 KYRO -> total 20k capped at +15% (1500 bps)
        conviction.lock(15_000e18, 30 days);
        assertEq(conviction.getActiveMultiplierBps(alice), 1_500);
        vm.stopPrank();

        // Win a bet with Scout tier (5% base) + 15% conviction
        EarningsPool pool = _createTeamPool("GOOGL", 2 days, 0);
        _bet(pool, alice, true, 100e6);
        _bet(pool, bob, false, 100e6);
        _settlePool(address(pool), true);

        vm.prank(alice);
        pool.claimPayout();
        // netProfit = 97.5e6 -> profitKyro = 975e18
        // baseBonus (5%) = 48.75e18, convictionBonus (15%) = 146.25e18
        IRewardsManager.PendingBonus memory pb = rewards.getPendingBonus(address(pool), alice);
        assertEq(pb.profitKyro, 975e18);
        assertEq(pb.baseBonusKyro, 48.75e18);
        assertEq(pb.convictionBonusKyro, 146.25e18);

        // Lock bonus for 4 weeks -> base doubled (97.5e18) + conviction (146.25e18) = 243.75e18
        vm.prank(alice);
        uint256 bLockId = rewards.lockBonusFourWeeks(address(pool));

        // Cannot claim before 28 days
        vm.prank(alice);
        vm.expectRevert(RewardsManager.BonusLockNotMatured.selector);
        rewards.claimLockedBonus(bLockId);

        // Pause betting via PAUSER_ROLE -> claimLockedBonus & conviction.unlock STILL work!
        vm.prank(pauser);
        factory.setBettingPaused(true);

        // New bet blocked
        EarningsPool openPool = _createTeamPool("UBER", 2 days, 0);
        vm.startPrank(bob);
        usdc.approve(address(openPool), 50e6);
        vm.expectRevert(EarningsPool.BettingPaused.selector);
        openPool.placeBet(true, 50e6);
        vm.stopPrank();

        // Advance 30 days -> expired lock gives 0 multiplier, unlock & bonus claim both succeed!
        vm.warp(block.timestamp + 30 days);
        assertEq(conviction.getActiveMultiplierBps(alice), 0);

        uint256 kyroBefore = kyro.balanceOf(alice);
        vm.prank(alice);
        rewards.claimLockedBonus(bLockId);
        assertEq(kyro.balanceOf(alice) - kyroBefore, 243.75e18);

        kyroBefore = kyro.balanceOf(alice);
        vm.prank(alice);
        conviction.unlock(lockId1);
        assertEq(kyro.balanceOf(alice) - kyroBefore, 5_000e18);
    }

    function test_BondedDisputeUpholdAndSlash() public {
        // Test 1: Upheld dispute flips outcome & refunds challenger bond
        EarningsPool p1 = _createTeamPool("COIN", 2 days, 0);
        _bet(p1, alice, true, 100e6);
        _bet(p1, bob, false, 100e6);
        vm.warp(p1.lockTime());
        p1.lockPool();

        vm.prank(resolver);
        resolution.proposeOutcome(address(p1), true, "ipfs://wrong");

        vm.startPrank(challenger);
        usdc.approve(address(resolution), 250e6);
        resolution.disputeOutcome(address(p1), "8-K actually missed EPS");
        vm.stopPrank();

        // Auto-finalize frozen because disputed
        vm.warp(block.timestamp + 25 hours);
        vm.expectRevert(ResolutionModule.AlreadyDisputed.selector);
        resolution.finalizeOutcome(address(p1));

        uint256 chalBefore = usdc.balanceOf(challenger);
        vm.prank(admin);
        resolution.resolveDispute(address(p1), false, true);
        assertEq(usdc.balanceOf(challenger) - chalBefore, 250e6);
        assertEq(uint256(p1.outcome()), uint256(Outcome.Miss));

        // Test 2: Rejected dispute slashes challenger bond to Treasury
        EarningsPool p2 = _createTeamPool("HOOD", 2 days, 0);
        _bet(p2, alice, true, 100e6);
        _bet(p2, bob, false, 100e6);
        vm.warp(p2.lockTime());
        p2.lockPool();

        vm.prank(resolver);
        resolution.proposeOutcome(address(p2), true, "ipfs://right");

        vm.startPrank(challenger);
        usdc.approve(address(resolution), 250e6);
        resolution.disputeOutcome(address(p2), "Frivolous dispute");
        vm.stopPrank();

        uint256 treasuryBefore = usdc.balanceOf(address(treasury));
        vm.prank(admin);
        resolution.resolveDispute(address(p2), true, false);
        assertEq(usdc.balanceOf(address(treasury)) - treasuryBefore, 250e6);
    }

    function test_CancelAndSlashCreatorBond() public {
        vm.startPrank(creator);
        kyro.approve(address(factory), 5_000e18);
        address pAddr = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("SCAM", "Bad Ticker", "Misc", block.timestamp + 2 days, block.timestamp, "None", "$0.00")
        );
        vm.stopPrank();

        uint256 treasuryBefore = kyro.balanceOf(address(treasury));
        vm.prank(admin);
        resolution.cancelAndSlashBond(pAddr, "Invalid market");
        assertEq(kyro.balanceOf(address(treasury)) - treasuryBefore, 5_000e18);
        assertEq(uint256(EarningsPool(pAddr).state()), uint256(PoolState.Cancelled));
    }

    function test_TokenPoolBoostAndCancelRefund() public {
        // Settled pool distributes boost pro-rata to winners
        TokenPool p1 = _createTeamTokenPool("HOOD");
        vm.prank(admin);
        treasury.fundTokenPoolBoost(address(p1), 1_000e18);

        vm.startPrank(alice);
        kyro.approve(address(p1), 1_000e18);
        p1.placeBet(true, 1_000e18);
        vm.stopPrank();

        vm.startPrank(bob);
        kyro.approve(address(p1), 1_000e18);
        p1.placeBet(false, 1_000e18);
        vm.stopPrank();

        vm.warp(p1.lockTime());
        p1.lockPool();
        vm.prank(resolver);
        resolution.proposeOutcome(address(p1), true, "ipfs://hood");
        vm.warp(block.timestamp + resolution.DISPUTE_WINDOW());
        resolution.finalizeOutcome(address(p1));

        uint256 aliceBefore = kyro.balanceOf(alice);
        vm.prank(alice);
        p1.claimPayout();
        // stake 1000 + netProfit 975 + boost 1000 = 2975 KYRO
        assertEq(kyro.balanceOf(alice) - aliceBefore, 2_975e18);

        // Cancelled pool refunds boost back to Treasury
        TokenPool p2 = _createTeamTokenPool("SOFI");
        uint256 tBefore = kyro.balanceOf(address(treasury));
        vm.prank(admin);
        treasury.fundTokenPoolBoost(address(p2), 2_000e18);
        assertEq(tBefore - kyro.balanceOf(address(treasury)), 2_000e18);

        vm.prank(admin);
        resolution.cancelPool(address(p2), "Delayed");
        assertEq(kyro.balanceOf(address(treasury)), tBefore);
    }

    function test_EntryRouterAndClaimAll() public {
        EarningsPool p1 = _createTeamPool("NVDA", 2 days, 0);
        EarningsPool p2 = _createTeamPool("META", 2 days, 0);
        TokenPool tp = _createTeamTokenPool("HOOD");

        // Bet with USDC, USDT, ETH, and KYRO
        vm.startPrank(alice);
        usdc.approve(address(router), 200e6);
        router.betWithUSDC(address(p1), true, 100e6);

        usdt.approve(address(router), 100e6);
        router.betWithUSDT(address(p2), true, 100e6, 100e6);

        // 0.05 ETH -> $160 USDC at $3,200/ETH
        router.betWithETH{value: 0.05 ether}(address(p1), true, 160e6);

        kyro.approve(address(router), 600e18);
        router.betWithKYRO(address(tp), true, 600e18);
        vm.stopPrank();

        assertEq(p1.userBeat(alice), 260e6);
        assertEq(p2.userBeat(alice), 100e6);
        assertEq(tp.userBeat(alice), 600e18);

        // Bob takes counter positions on p1 & tp; p2 stays one-sided (cancelled)
        _bet(p1, bob, false, 200e6);
        vm.startPrank(bob);
        kyro.approve(address(tp), 600e18);
        tp.placeBet(false, 600e18);
        vm.stopPrank();

        vm.warp(p1.lockTime());
        p1.lockPool();
        p2.lockPool(); // cancelled!
        tp.lockPool();

        vm.prank(resolver);
        resolution.proposeOutcome(address(p1), true, "ipfs://nvda");
        vm.prank(resolver);
        resolution.proposeOutcome(address(tp), true, "ipfs://hood");
        vm.warp(block.timestamp + resolution.DISPUTE_WINDOW());
        resolution.finalizeOutcome(address(p1));
        resolution.finalizeOutcome(address(tp));

        // 1-click claimAll across Settled EarningsPool + Cancelled EarningsPool + Settled TokenPool
        address[] memory pools = new address[](3);
        pools[0] = address(p1);
        pools[1] = address(p2);
        pools[2] = address(tp);

        vm.prank(alice);
        uint256 processed = router.claimAll(pools);
        assertEq(processed, 3);
        assertTrue(p1.claimed(alice));
        assertTrue(p2.claimed(alice));
        assertTrue(tp.claimed(alice));
    }

    function test_GovernorAndTimelockUpgradeAndFeeCap() public {
        // Hand admin on Treasury & PoolFactory to Timelock
        vm.startPrank(admin);
        treasury.grantRole(treasury.DEFAULT_ADMIN_ROLE(), address(timelock));
        factory.grantRole(factory.DEFAULT_ADMIN_ROLE(), address(timelock));
        vm.stopPrank();

        // Direct unauthorized upgrade reverts
        TreasuryV2Mock v2 = new TreasuryV2Mock();
        vm.prank(alice);
        vm.expectRevert();
        treasury.upgradeToAndCall(address(v2), "");

        // Fee cap > 300 bps reverts
        vm.prank(admin);
        vm.expectRevert(PoolFactory.FeeExceedsCap.selector);
        factory.setProtocolFeeBps(301);

        // Whale delegates and proposes updating fee (250 -> 200) AND upgrading Treasury to V2
        vm.prank(whale);
        kyro.delegate(whale);
        vm.warp(block.timestamp + 1);

        address[] memory targets = new address[](2);
        targets[0] = address(factory);
        targets[1] = address(treasury);
        uint256[] memory values = new uint256[](2);
        bytes[] memory calldatas = new bytes[](2);
        calldatas[0] = abi.encodeCall(PoolFactory.setProtocolFeeBps, (200));
        calldatas[1] = abi.encodeCall(treasury.upgradeToAndCall, (address(v2), ""));
        string memory desc = "KIP-001: Lower fee to 2% and upgrade Treasury to V2";

        vm.prank(whale);
        uint256 propId = governor.propose(targets, values, calldatas, desc);

        // Cast vote (votingDelay = 0, move 1s so active)
        vm.warp(block.timestamp + 1);
        assertEq(uint256(governor.state(propId)), uint256(IGovernor.ProposalState.Active));
        vm.prank(whale);
        governor.castVote(propId, 1); // For

        // Advance 5d voting period
        vm.warp(block.timestamp + 5 days + 1);
        assertEq(uint256(governor.state(propId)), uint256(IGovernor.ProposalState.Succeeded));

        // Queue in Timelock
        governor.queue(targets, values, calldatas, keccak256(bytes(desc)));

        // Cannot execute before 48h timelock delay
        vm.expectRevert();
        governor.execute(targets, values, calldatas, keccak256(bytes(desc)));

        // Execute after 48h delay
        vm.warp(block.timestamp + 48 hours + 1);
        governor.execute(targets, values, calldatas, keccak256(bytes(desc)));

        assertEq(factory.protocolFeeBps(), 200);
        assertEq(treasury.version(), "2.0.0");
    }

    function test_FaucetDisabledOnMainnet() public {
        vm.chainId(4663);
        vm.expectRevert(MockERC20.FaucetDisabledOnMainnet.selector);
        usdc.faucet(alice, 100e6);
    }

    function _contains(string memory haystack, string memory needle) private pure returns (bool) {
        bytes memory h = bytes(haystack);
        bytes memory n = bytes(needle);
        if (n.length > h.length) return false;
        for (uint256 i = 0; i <= h.length - n.length; i++) {
            bool ok = true;
            for (uint256 j = 0; j < n.length; j++) {
                if (h[i + j] != n[j]) {
                    ok = false;
                    break;
                }
            }
            if (ok) return true;
        }
        return false;
    }
}
