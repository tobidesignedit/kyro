// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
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

/// @title DeployKyro
/// @notice Deploys mocks (when local/testnet & unset), all 12 core contracts + KyroTimelock, wires roles, writes deployments/<chainId>.json.
contract DeployKyro is Script {
    struct Deployment {
        address usdc;
        address usdt;
        address swapRouter;
        address kyroToken;
        address timelock;
        address governor;
        address treasury;
        address tierBadge;
        address tierRegistry;
        address convictionLock;
        address rewardsManager;
        address earningsPoolImpl;
        address tokenPoolImpl;
        address poolFactory;
        address resolutionModule;
        address entryRouter;
    }

    function run() external returns (Deployment memory d) {
        uint256 deployerKey = vm.envOr("PRIVATE_KEY", uint256(0));
        address deployer;
        if (deployerKey != 0) {
            deployer = vm.addr(deployerKey);
        } else if (block.chainid == 31337) {
            // Local Anvil #0 default key — local devnet ONLY
            deployerKey = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
            deployer = vm.addr(deployerKey);
        } else {
            // Use --account <keystore>, --ledger, --trezor, or --private-key with forge script
            deployer = msg.sender;
        }
        uint256 timelockDelay = vm.envOr("TIMELOCK_DELAY", uint256(48 hours));

        address usdcEnv = vm.envOr("USDC_ADDRESS", address(0));
        address usdtEnv = vm.envOr("USDT_ADDRESS", address(0));
        address routerEnv = vm.envOr("SWAP_ROUTER_ADDRESS", address(0));

        if (deployerKey != 0) {
            vm.startBroadcast(deployerKey);
        } else {
            vm.startBroadcast();
        }

        // 1. Settlement tokens & router (deploy mocks on local/testnet when env vars are unset)
        bool isTestOrLocal = block.chainid == 31337 || block.chainid == 46630;
        if (usdcEnv == address(0)) {
            require(isTestOrLocal, "USDC_ADDRESS required on mainnet");
            MockERC20 mockUsdc = new MockERC20("USD Coin", "USDC", 6, deployer);
            d.usdc = address(mockUsdc);
            mockUsdc.mint(deployer, 1_000_000e6);
        } else {
            d.usdc = usdcEnv;
        }

        if (usdtEnv == address(0)) {
            require(isTestOrLocal, "USDT_ADDRESS required on mainnet");
            MockERC20 mockUsdt = new MockERC20("Tether USD", "USDT", 6, deployer);
            d.usdt = address(mockUsdt);
            mockUsdt.mint(deployer, 500_000e6);
        } else {
            d.usdt = usdtEnv;
        }

        if (routerEnv == address(0)) {
            require(isTestOrLocal, "SWAP_ROUTER_ADDRESS required on mainnet");
            d.swapRouter = address(new MockSwapRouter(d.usdt, d.usdc));
        } else {
            d.swapRouter = routerEnv;
        }

        // 2. Governance: Timelock, Token, Governor
        address[] memory proposers = new address[](0);
        address[] memory executors = new address[](1);
        executors[0] = address(0); // open execution after timelock delay
        KyroTimelock timelock = new KyroTimelock(timelockDelay, proposers, executors, deployer);
        d.timelock = address(timelock);

        KyroToken kyroToken = new KyroToken(deployer);
        d.kyroToken = address(kyroToken);

        KyroGovernor governor = new KyroGovernor(kyroToken, timelock);
        d.governor = address(governor);

        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));

        // 3. Treasury (UUPS)
        Treasury treasuryImpl = new Treasury();
        d.treasury = address(
            new ERC1967Proxy(
                address(treasuryImpl),
                abi.encodeCall(Treasury.initialize, (deployer, d.kyroToken, d.usdc))
            )
        );
        Treasury treasury = Treasury(payable(d.treasury));

        // 4. TierBadge (Immutable soulbound) & TierRegistry (UUPS)
        TierBadge tierBadge = new TierBadge(deployer);
        d.tierBadge = address(tierBadge);

        TierRegistry tierRegistryImpl = new TierRegistry();
        d.tierRegistry = address(
            new ERC1967Proxy(
                address(tierRegistryImpl),
                abi.encodeCall(TierRegistry.initialize, (deployer, d.tierBadge))
            )
        );
        TierRegistry tierRegistry = TierRegistry(d.tierRegistry);
        tierBadge.grantRole(tierBadge.REGISTRY_ROLE(), d.tierRegistry);

        // 5. ConvictionLock (UUPS)
        ConvictionLock convictionImpl = new ConvictionLock();
        d.convictionLock = address(
            new ERC1967Proxy(
                address(convictionImpl),
                abi.encodeCall(ConvictionLock.initialize, (deployer, d.kyroToken))
            )
        );

        // 6. RewardsManager (UUPS)
        RewardsManager rewardsImpl = new RewardsManager();
        d.rewardsManager = address(
            new ERC1967Proxy(
                address(rewardsImpl),
                abi.encodeCall(
                    RewardsManager.initialize,
                    (deployer, d.treasury, d.tierRegistry, d.convictionLock)
                )
            )
        );
        RewardsManager rewardsManager = RewardsManager(d.rewardsManager);

        // 7. Pool clone implementations
        d.earningsPoolImpl = address(new EarningsPool());
        d.tokenPoolImpl = address(new TokenPool());

        // 8. PoolFactory (UUPS)
        PoolFactory factoryImpl = new PoolFactory();
        d.poolFactory = address(
            new ERC1967Proxy(
                address(factoryImpl),
                abi.encodeCall(
                    PoolFactory.initialize,
                    (
                        deployer,
                        d.earningsPoolImpl,
                        d.tokenPoolImpl,
                        d.usdc,
                        d.kyroToken,
                        d.tierRegistry,
                        d.rewardsManager,
                        d.treasury
                    )
                )
            )
        );
        PoolFactory poolFactory = PoolFactory(d.poolFactory);

        // 9. ResolutionModule (UUPS)
        ResolutionModule resolutionImpl = new ResolutionModule();
        d.resolutionModule = address(
            new ERC1967Proxy(
                address(resolutionImpl),
                abi.encodeCall(
                    ResolutionModule.initialize,
                    (deployer, d.usdc, d.poolFactory, d.treasury)
                )
            )
        );

        // 10. EntryRouter (UUPS)
        EntryRouter routerImpl = new EntryRouter();
        d.entryRouter = address(
            new ERC1967Proxy(
                address(routerImpl),
                abi.encodeCall(
                    EntryRouter.initialize,
                    (deployer, d.usdc, d.usdt, d.kyroToken, d.swapRouter)
                )
            )
        );

        // 11. Wire cross-contract roles
        poolFactory.setResolutionModule(d.resolutionModule);
        treasury.grantRole(treasury.REWARDS_ROLE(), d.rewardsManager);
        treasury.grantRole(treasury.SEEDER_ROLE(), d.poolFactory);
        tierRegistry.grantRole(tierRegistry.FACTORY_ROLE(), d.poolFactory);
        rewardsManager.grantRole(rewardsManager.FACTORY_ROLE(), d.poolFactory);

        // 12. Fund Treasury with 80M $KYRO reserves (and 250k USDC on local/testnet for seeding)
        kyroToken.transfer(d.treasury, 80_000_000e18);
        if (isTestOrLocal) {
            kyroToken.delegate(deployer);
            if (usdcEnv == address(0)) {
                MockERC20(d.usdc).mint(d.treasury, 250_000e6);
            }
        }

        // On mainnet enforce timelock floor and hand all admin, operational roles, and remaining KYRO off the deployer key
        if (block.chainid == 4663) {
            require(timelockDelay >= 48 hours, "TIMELOCK_DELAY must be >= 48h on mainnet");
            address opsMultisig = vm.envAddress("OPS_MULTISIG_ADDRESS");
            require(opsMultisig != address(0), "OPS_MULTISIG_ADDRESS required on mainnet");
            address resolverAddr = vm.envOr("RESOLVER_ADDRESS", opsMultisig);
            address pauserAddr = vm.envOr("PAUSER_ADDRESS", opsMultisig);
            address tierGranterAddr = vm.envOr("TIER_GRANTER_ADDRESS", opsMultisig);
            address treasuryMultisig = vm.envOr("TREASURY_MULTISIG_ADDRESS", opsMultisig);

            ResolutionModule resolution = ResolutionModule(d.resolutionModule);

            // Grant operational roles to multisig/dedicated signers
            treasury.grantRole(treasury.SEEDER_ROLE(), opsMultisig);
            tierRegistry.grantRole(tierRegistry.TIER_GRANTER_ROLE(), tierGranterAddr);
            resolution.grantRole(resolution.RESOLVER_ROLE(), resolverAddr);
            poolFactory.grantRole(poolFactory.PAUSER_ROLE(), pauserAddr);

            // Revoke all deployer operational roles
            treasury.revokeRole(treasury.SEEDER_ROLE(), deployer);
            tierRegistry.revokeRole(tierRegistry.FACTORY_ROLE(), deployer);
            tierRegistry.revokeRole(tierRegistry.TIER_GRANTER_ROLE(), deployer);
            rewardsManager.revokeRole(rewardsManager.FACTORY_ROLE(), deployer);
            resolution.revokeRole(resolution.FACTORY_ROLE(), deployer);
            resolution.revokeRole(resolution.RESOLVER_ROLE(), deployer);
            poolFactory.revokeRole(poolFactory.PAUSER_ROLE(), deployer);

            // Move remaining 20M $KYRO from deployer to treasury multisig
            uint256 deployerKyro = kyroToken.balanceOf(deployer);
            if (deployerKyro > 0) {
                kyroToken.transfer(treasuryMultisig, deployerKyro);
            }

            // Hand DEFAULT_ADMIN_ROLE exclusively to KyroTimelock
            bytes32 adminRole = treasury.DEFAULT_ADMIN_ROLE();
            treasury.grantRole(adminRole, d.timelock);
            tierRegistry.grantRole(adminRole, d.timelock);
            ConvictionLock(d.convictionLock).grantRole(adminRole, d.timelock);
            rewardsManager.grantRole(adminRole, d.timelock);
            poolFactory.grantRole(adminRole, d.timelock);
            resolution.grantRole(adminRole, d.timelock);
            EntryRouter(d.entryRouter).grantRole(adminRole, d.timelock);
            tierBadge.grantRole(adminRole, d.timelock);

            treasury.renounceRole(adminRole, deployer);
            tierRegistry.renounceRole(adminRole, deployer);
            ConvictionLock(d.convictionLock).renounceRole(adminRole, deployer);
            rewardsManager.renounceRole(adminRole, deployer);
            poolFactory.renounceRole(adminRole, deployer);
            resolution.renounceRole(adminRole, deployer);
            EntryRouter(d.entryRouter).renounceRole(adminRole, deployer);
            tierBadge.renounceRole(adminRole, deployer);
            timelock.renounceRole(timelock.DEFAULT_ADMIN_ROLE(), deployer);
        }

        // TESTNET-ONLY optional role overrides; defaults to deployer for single-wallet testing, never used on mainnet.
        if (block.chainid == 46630) {
            address resolverAddr = vm.envOr("RESOLVER_ADDRESS", address(0));
            if (resolverAddr != address(0) && resolverAddr != deployer) {
                ResolutionModule(d.resolutionModule).grantRole(
                    ResolutionModule(d.resolutionModule).RESOLVER_ROLE(),
                    resolverAddr
                );
            }
            address pauserAddr = vm.envOr("PAUSER_ADDRESS", address(0));
            if (pauserAddr != address(0) && pauserAddr != deployer) {
                poolFactory.grantRole(poolFactory.PAUSER_ROLE(), pauserAddr);
            }
            address tierGranterAddr = vm.envOr("TIER_GRANTER_ADDRESS", address(0));
            if (tierGranterAddr != address(0) && tierGranterAddr != deployer) {
                tierRegistry.grantRole(tierRegistry.TIER_GRANTER_ROLE(), tierGranterAddr);
            }
        }

        vm.stopBroadcast();

        if (!vm.envOr("SKIP_WRITE_DEPLOYMENT", false)) {
            _writeDeploymentJson(d);
            console2.log("Kyro deployment saved for chainId:", block.chainid);
        } else {
            console2.log("SKIP_WRITE_DEPLOYMENT=true; dry-run complete for chainId:", block.chainid);
        }
    }

    function _writeDeploymentJson(Deployment memory d) private {
        string memory root = "deployment";
        vm.serializeUint(root, "chainId", block.chainid);
        vm.serializeAddress(root, "usdc", d.usdc);
        vm.serializeAddress(root, "usdt", d.usdt);
        vm.serializeAddress(root, "swapRouter", d.swapRouter);
        vm.serializeAddress(root, "kyroToken", d.kyroToken);
        vm.serializeAddress(root, "timelock", d.timelock);
        vm.serializeAddress(root, "governor", d.governor);
        vm.serializeAddress(root, "treasury", d.treasury);
        vm.serializeAddress(root, "tierBadge", d.tierBadge);
        vm.serializeAddress(root, "tierRegistry", d.tierRegistry);
        vm.serializeAddress(root, "convictionLock", d.convictionLock);
        vm.serializeAddress(root, "rewardsManager", d.rewardsManager);
        vm.serializeAddress(root, "earningsPoolImpl", d.earningsPoolImpl);
        vm.serializeAddress(root, "tokenPoolImpl", d.tokenPoolImpl);
        vm.serializeAddress(root, "poolFactory", d.poolFactory);
        vm.serializeAddress(root, "resolutionModule", d.resolutionModule);
        string memory json = vm.serializeAddress(root, "entryRouter", d.entryRouter);

        string memory path = string.concat("deployments/", vm.toString(block.chainid), ".json");
        vm.writeJson(json, path);
    }
}
