// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {KyroToken} from "../src/KyroToken.sol";
import {Treasury} from "../src/Treasury.sol";
import {TierBadge} from "../src/TierBadge.sol";
import {TierRegistry} from "../src/TierRegistry.sol";
import {ConvictionLock} from "../src/ConvictionLock.sol";
import {RewardsManager} from "../src/RewardsManager.sol";
import {EarningsPool} from "../src/EarningsPool.sol";
import {TokenPool} from "../src/TokenPool.sol";
import {PoolFactory} from "../src/PoolFactory.sol";
import {ResolutionModule} from "../src/ResolutionModule.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {PoolState} from "../src/interfaces/IKyroInterfaces.sol";

contract KyroInvariantHandler is Test {
    PoolFactory public factory;
    ResolutionModule public resolution;
    EarningsPool public pool;
    TierRegistry public registry;
    TierBadge public badge;
    MockERC20 public usdc;
    address public admin;
    address public resolver;

    address[] public users;
    mapping(address => uint256) public initialBadgeId;
    mapping(address => uint8) public maxSeenEarnedTier;

    constructor(
        PoolFactory factory_,
        ResolutionModule resolution_,
        EarningsPool pool_,
        TierRegistry registry_,
        TierBadge badge_,
        MockERC20 usdc_,
        address admin_,
        address resolver_
    ) {
        factory = factory_;
        resolution = resolution_;
        pool = pool_;
        registry = registry_;
        badge = badge_;
        usdc = usdc_;
        admin = admin_;
        resolver = resolver_;

        for (uint256 i = 1; i <= 5; i++) {
            address u = address(uint160(0x1000 + i));
            users.push(u);
            vm.prank(admin);
            usdc.mint(u, 100_000e6);
        }
    }

    function placeBet(uint256 userIdx, bool isBeat, uint256 amountSeed) external {
        if (pool.state() != PoolState.Open) return;
        address user = users[userIdx % users.length];
        uint256 amount = bound(amountSeed, 5e6, 200e6);

        vm.startPrank(user);
        usdc.approve(address(pool), amount);
        try pool.placeBet(isBeat, amount) {
            if (initialBadgeId[user] == 0) {
                initialBadgeId[user] = badge.tokenIdOf(user);
            }
            uint8 earned = registry.earnedTier(user);
            if (earned > maxSeenEarnedTier[user]) {
                maxSeenEarnedTier[user] = earned;
            }
        } catch {}
        vm.stopPrank();
    }

    function lockAndSettle(bool outcomeBeat) external {
        if (pool.state() != PoolState.Open) return;
        vm.warp(pool.lockTime());
        pool.lockPool();
        if (pool.state() == PoolState.Locked) {
            vm.prank(resolver);
            resolution.proposeOutcome(address(pool), outcomeBeat, "ipfs://inv");
            vm.warp(block.timestamp + resolution.DISPUTE_WINDOW());
            resolution.finalizeOutcome(address(pool));
        }
    }

    function claim(uint256 userIdx) external {
        address user = users[userIdx % users.length];
        vm.startPrank(user);
        if (pool.state() == PoolState.Settled) {
            try pool.claimPayout() {} catch {}
        } else if (pool.state() == PoolState.Cancelled) {
            try pool.claimRefund() {} catch {}
        }
        vm.stopPrank();
    }

    function trySetFee(uint256 feeBps) external {
        vm.prank(admin);
        try factory.setProtocolFeeBps(feeBps) {} catch {}
    }

    function tryTransferBadge(uint256 userIdx, uint256 toIdx) external {
        address user = users[userIdx % users.length];
        address to = users[toIdx % users.length];
        uint256 id = badge.tokenIdOf(user);
        if (id == 0) return;
        vm.prank(user);
        try badge.transferFrom(user, to, id) {} catch {}
    }

    function getUsers() external view returns (address[] memory) {
        return users;
    }
}

contract KyroInvariantsTest is StdInvariant, Test {
    address internal admin = makeAddr("admin");
    address internal resolver = makeAddr("resolver");

    MockERC20 internal usdc;
    KyroToken internal kyro;
    Treasury internal treasury;
    TierBadge internal badge;
    TierRegistry internal registry;
    ConvictionLock internal conviction;
    RewardsManager internal rewards;
    PoolFactory internal factory;
    ResolutionModule internal resolution;
    EarningsPool internal pool;
    KyroInvariantHandler internal handler;

    function setUp() public {
        vm.warp(1_760_000_000);
        vm.chainId(31337);

        vm.startPrank(admin);
        usdc = new MockERC20("USDC", "USDC", 6, admin);
        kyro = new KyroToken(admin);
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
        factory = PoolFactory(
            address(
                new ERC1967Proxy(
                    address(new PoolFactory()),
                    abi.encodeCall(
                        PoolFactory.initialize,
                        (
                            admin,
                            address(new EarningsPool()),
                            address(new TokenPool()),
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
        factory.setResolutionModule(address(resolution));
        treasury.grantRole(treasury.REWARDS_ROLE(), address(rewards));
        registry.grantRole(registry.FACTORY_ROLE(), address(factory));
        rewards.grantRole(rewards.FACTORY_ROLE(), address(factory));
        resolution.grantRole(resolution.RESOLVER_ROLE(), resolver);
        kyro.transfer(address(treasury), 50_000_000e18);

        address pAddr = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("NVDA", "NVIDIA", "Semis", block.timestamp + 2 days, block.timestamp, "SEC 8-K", "$0.84")
        );
        pool = EarningsPool(pAddr);
        vm.stopPrank();

        handler = new KyroInvariantHandler(factory, resolution, pool, registry, badge, usdc, admin, resolver);
        targetContract(address(handler));
    }

    function invariant_PayoutsPlusFeesNeverExceedDeposits() public view {
        assertLe(pool.totalPayouts() + pool.totalFees(), pool.totalDeposits());
    }

    function invariant_ProtocolFeeCappedAt300Bps() public view {
        assertLe(factory.protocolFeeBps(), 300);
        assertLe(pool.protocolFeeBps(), 300);
    }

    function invariant_TierBadgeNonTransferableAndTierMonotonic() public view {
        address[] memory users = handler.getUsers();
        for (uint256 i = 0; i < users.length; i++) {
            address u = users[i];
            uint256 expectedId = handler.initialBadgeId(u);
            if (expectedId != 0) {
                assertEq(badge.ownerOf(expectedId), u);
                assertEq(badge.tokenIdOf(u), expectedId);
            }
            assertGe(registry.earnedTier(u), handler.maxSeenEarnedTier(u));
        }
    }
}
