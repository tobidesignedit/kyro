// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";
import {KyroToken} from "../src/KyroToken.sol";
import {KyroGovernor} from "../src/KyroGovernor.sol";
import {Treasury} from "../src/Treasury.sol";
import {TierRegistry} from "../src/TierRegistry.sol";
import {ConvictionLock} from "../src/ConvictionLock.sol";
import {EarningsPool} from "../src/EarningsPool.sol";
import {TokenPool} from "../src/TokenPool.sol";
import {PoolFactory} from "../src/PoolFactory.sol";
import {ResolutionModule} from "../src/ResolutionModule.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

/// @title SeedLocalPools
/// @notice Seeds 10 realistic earnings pools covering every UI state, grants a sample team tier, locks $KYRO, and creates a live Governor proposal.
/// @dev Set SIMULATE_WARP=true only during dry-run simulation (never with --broadcast on live Anvil; use cast rpc evm_increaseTime between phases instead).
contract SeedLocalPools is Script {
    using stdJson for string;

    function run() external {
        uint256 deployerKey = vm.envOr(
            "PRIVATE_KEY",
            uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80)
        );
        uint256 aliceKey = vm.envOr(
            "ALICE_KEY",
            uint256(0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d)
        );
        uint256 bobKey = vm.envOr(
            "BOB_KEY",
            uint256(0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a)
        );
        bool simulateWarp = vm.envOr("SIMULATE_WARP", false);

        address deployer = vm.addr(deployerKey);
        address alice = vm.addr(aliceKey);
        address bob = vm.addr(bobKey);

        string memory depPath = string.concat("deployments/", vm.toString(block.chainid), ".json");
        string memory json = vm.readFile(depPath);

        MockERC20 usdc = MockERC20(json.readAddress(".usdc"));
        KyroToken kyro = KyroToken(json.readAddress(".kyroToken"));
        KyroGovernor governor = KyroGovernor(payable(json.readAddress(".governor")));
        Treasury treasury = Treasury(payable(json.readAddress(".treasury")));
        TierRegistry registry = TierRegistry(json.readAddress(".tierRegistry"));
        ConvictionLock conviction = ConvictionLock(json.readAddress(".convictionLock"));
        PoolFactory factory = PoolFactory(json.readAddress(".poolFactory"));
        ResolutionModule resolution = ResolutionModule(json.readAddress(".resolutionModule"));

        uint256 nowTs = block.timestamp;

        vm.startBroadcast(deployerKey);

        // Fund Alice and Bob for realistic pool activity
        usdc.mint(alice, 10_000e6);
        usdc.mint(bob, 10_000e6);
        kyro.transfer(alice, 50_000e18);
        kyro.transfer(bob, 50_000e18);

        // Grant Alice a sample team Operator tier (3) for 30 days
        registry.grantTier(alice, 3, "Launch partner", nowTs + 30 days);

        // Create 10 realistic pools:
        address nvda = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("NVDA", "NVIDIA Corp", "Semiconductors", nowTs + 3 days, nowTs, "SEC 8-K", "$0.84")
        );
        address aapl = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("AAPL", "Apple Inc", "Consumer Tech", nowTs + 4 days, nowTs + 45 minutes, "SEC 8-K", "$2.35")
        );
        address tsla = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("TSLA", "Tesla Inc", "Auto & Robotics", nowTs + 5 days, nowTs + 12 hours, "SEC 8-K", "$0.76")
        );
        address msft = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("MSFT", "Microsoft Corp", "Cloud & AI", nowTs + 6 days, nowTs, "SEC 8-K", "$3.11")
        );
        address hood = factory.createTokenPool(
            PoolFactory.CreatePoolRequest("HOOD", "Robinhood Markets", "Fintech", nowTs + 2 days, nowTs, "SEC 8-K", "$0.42")
        );
        address amzn = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("AMZN", "Amazon.com Inc", "Cloud & Retail", nowTs + 45 minutes, nowTs, "SEC 8-K", "$1.48")
        );
        address meta = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("META", "Meta Platforms", "Internet", nowTs + 45 minutes, nowTs, "SEC 8-K", "$6.75")
        );
        address googl = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("GOOGL", "Alphabet Inc", "Internet", nowTs + 45 minutes, nowTs, "SEC 8-K", "$2.12")
        );
        address coin = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("COIN", "Coinbase Global", "Crypto", nowTs + 45 minutes, nowTs, "SEC 8-K", "$1.19")
        );
        address nflx = factory.createEarningsPool(
            PoolFactory.CreatePoolRequest("NFLX", "Netflix Inc", "Media", nowTs + 45 minutes, nowTs, "SEC 8-K", "$4.20")
        );

        // Seed liquidity + $KYRO boost on HOOD
        treasury.seedEarningsPool(nvda, 400e6, 250e6);
        treasury.seedEarningsPool(aapl, 300e6, 300e6);
        treasury.seedEarningsPool(tsla, 200e6, 350e6);
        treasury.seedEarningsPool(msft, 500e6, 280e6);
        treasury.seedEarningsPool(hood, 1_500e18, 1_200e18);
        treasury.fundTokenPoolBoost(hood, 10_000e18);

        // Delegate votes & create active governance proposal
        kyro.delegate(deployer);
        vm.stopBroadcast();

        // Alice bets on Open pools + AAPL (Operator 1h early access) + HOOD ($KYRO) + locks conviction $KYRO
        vm.startBroadcast(aliceKey);
        usdc.approve(nvda, 500e6);
        EarningsPool(nvda).placeBet(true, 350e6);
        usdc.approve(aapl, 500e6);
        EarningsPool(aapl).placeBet(true, 200e6);
        usdc.approve(amzn, 500e6);
        EarningsPool(amzn).placeBet(true, 250e6);
        usdc.approve(meta, 500e6);
        EarningsPool(meta).placeBet(true, 300e6);
        usdc.approve(googl, 500e6);
        EarningsPool(googl).placeBet(true, 400e6);
        usdc.approve(coin, 500e6);
        EarningsPool(coin).placeBet(true, 200e6);
        usdc.approve(nflx, 500e6);
        EarningsPool(nflx).placeBet(false, 150e6);

        kyro.approve(hood, 2_000e18);
        TokenPool(hood).placeBet(true, 1_000e18);

        kyro.approve(address(conviction), 5_000e18);
        conviction.lock(5_000e18, 30 days);
        vm.stopBroadcast();

        // Bob takes counter positions so all pools have healthy two-sided liquidity
        vm.startBroadcast(bobKey);
        usdc.approve(nvda, 500e6);
        EarningsPool(nvda).placeBet(false, 250e6);
        usdc.approve(amzn, 500e6);
        EarningsPool(amzn).placeBet(false, 250e6);
        usdc.approve(meta, 500e6);
        EarningsPool(meta).placeBet(false, 300e6);
        usdc.approve(googl, 500e6);
        EarningsPool(googl).placeBet(false, 350e6);
        usdc.approve(coin, 500e6);
        EarningsPool(coin).placeBet(false, 350e6);
        kyro.approve(hood, 1_000e18);
        TokenPool(hood).placeBet(false, 750e18);
        vm.stopBroadcast();

        // Create active governance proposal (valid when deployer delegated in an earlier block/timestamp)
        if (kyro.getPastVotes(deployer, block.timestamp - 1) >= governor.proposalThreshold()) {
            vm.startBroadcast(deployerKey);
            address[] memory targets = new address[](1);
            targets[0] = address(factory);
            uint256[] memory values = new uint256[](1);
            bytes[] memory calldatas = new bytes[](1);
            calldatas[0] = abi.encodeCall(PoolFactory.setProtocolFeeBps, (225));
            governor.propose(targets, values, calldatas, "KIP-001: Reduce protocol fee from 2.50% to 2.25%");
            vm.stopBroadcast();
        } else {
            console2.log("Skipping proposal: wait 1 block after delegation so pastVotes > threshold.");
        }

        // Optional dry-run simulation warp to preview Locked / Resolving / Settled / Cancelled transitions
        if (simulateWarp && block.chainid == 31337) {
            vm.warp(nowTs + 20 minutes);
            vm.startBroadcast(deployerKey);
            EarningsPool(amzn).lockPool();
            EarningsPool(meta).lockPool();
            EarningsPool(googl).lockPool();
            EarningsPool(coin).lockPool();
            EarningsPool(nflx).lockPool();

            resolution.proposeOutcome(meta, true, "ipfs://kyro/evidence/meta-q4");
            resolution.proposeOutcome(googl, true, "ipfs://kyro/evidence/googl-q4");
            resolution.proposeOutcome(coin, false, "ipfs://kyro/evidence/coin-q4");
            resolution.cancelPool(nflx, "Earnings date postponed");
            vm.stopBroadcast();

            vm.warp(nowTs + 20 minutes + 24 hours + 1);
            vm.startBroadcast(deployerKey);
            resolution.finalizeOutcome(googl);
            resolution.finalizeOutcome(coin);
            vm.stopBroadcast();
        }

        console2.log("Seeded 10 pools successfully. Sample NVDA:", nvda, "HOOD ($KYRO):", hood);
        if (tsla == address(0) || msft == address(0)) revert("Unreachable");
    }
}
