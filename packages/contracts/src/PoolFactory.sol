// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuardUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {
    IKyroPool,
    IPoolFactory,
    ITierRegistry,
    IRewardsManager,
    IResolutionModule,
    PoolState
} from "./interfaces/IKyroInterfaces.sol";
import {EarningsPool} from "./EarningsPool.sol";
import {TokenPool} from "./TokenPool.sol";
import {KyroEvents} from "./libraries/KyroEvents.sol";

/// @title PoolFactory
/// @notice UUPS factory deploying EIP-1167 EarningsPool & TokenPool clones, holding creator bonds, and managing bettingPaused.
contract PoolFactory is
    Initializable,
    AccessControlUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    IPoolFactory
{
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant RESOLUTION_ROLE = keccak256("RESOLUTION_ROLE");

    uint256 public constant MAX_FEE_BPS = 300; // Hard cap: 3%
    uint256 public constant LOCK_LEAD_TIME = 30 minutes;

    address public earningsPoolImpl;
    address public tokenPoolImpl;

    IERC20 public usdcToken;
    IERC20 public kyroToken;
    ITierRegistry public tierRegistry;
    IRewardsManager public rewardsManager;
    IResolutionModule public resolutionModule;
    address public treasury;

    uint256 public override protocolFeeBps;
    uint256 public marketCreationBond;
    bool public override bettingPaused;

    address[] private _allPools;
    mapping(address => bool) public isPool;

    struct BondRecord {
        address creator;
        uint256 amount;
        bool resolved;
    }

    mapping(address => BondRecord) public creatorBonds;

    struct CreatePoolRequest {
        string ticker;
        string company;
        string sector;
        uint256 reportTime;
        uint256 publicOpenTime;
        string dataSource;
        string consensusEps;
    }

    event ProtocolFeeUpdated(uint256 newFeeBps);
    event MarketCreationBondUpdated(uint256 newBond);
    event BettingPausedSet(bool paused);
    event ImplementationsUpdated(address earningsImpl, address tokenImpl);
    event CreatorBondResolved(address indexed pool, address indexed creator, uint256 amount, bool returned);

    error ZeroAddress();
    error FeeExceedsCap();
    error InvalidReportTime();
    error Unauthorized();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address admin,
        address earningsPoolImpl_,
        address tokenPoolImpl_,
        address usdcToken_,
        address kyroToken_,
        address tierRegistry_,
        address rewardsManager_,
        address treasury_
    ) external initializer {
        if (
            admin == address(0) || earningsPoolImpl_ == address(0) || tokenPoolImpl_ == address(0)
                || usdcToken_ == address(0) || kyroToken_ == address(0) || tierRegistry_ == address(0)
                || rewardsManager_ == address(0) || treasury_ == address(0)
        ) {
            revert ZeroAddress();
        }
        __AccessControl_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        earningsPoolImpl = earningsPoolImpl_;
        tokenPoolImpl = tokenPoolImpl_;
        usdcToken = IERC20(usdcToken_);
        kyroToken = IERC20(kyroToken_);
        tierRegistry = ITierRegistry(tierRegistry_);
        rewardsManager = IRewardsManager(rewardsManager_);
        treasury = treasury_;

        protocolFeeBps = 250; // 2.5%
        marketCreationBond = 5_000e18; // 5,000 $KYRO (halved to 2,500 for Apex)

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    function setResolutionModule(address resolutionModule_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (resolutionModule_ == address(0)) revert ZeroAddress();
        resolutionModule = IResolutionModule(resolutionModule_);
        _grantRole(RESOLUTION_ROLE, resolutionModule_);
    }

    function createEarningsPool(CreatePoolRequest calldata req) external nonReentrant returns (address pool) {
        return _createPool(req, false);
    }

    function createTokenPool(CreatePoolRequest calldata req) external nonReentrant returns (address pool) {
        return _createPool(req, true);
    }

    function _createPool(CreatePoolRequest calldata req, bool isToken) private returns (address pool) {
        if (address(resolutionModule) == address(0)) revert ZeroAddress();
        if (req.reportTime <= block.timestamp + LOCK_LEAD_TIME) revert InvalidReportTime();

        bool isTeam = hasRole(DEFAULT_ADMIN_ROLE, msg.sender);
        uint256 bondAmount = 0;

        if (!isTeam) {
            (uint8 tier,) = tierRegistry.getEffectiveTier(msg.sender);
            bondAmount = tier == 4 ? marketCreationBond / 2 : marketCreationBond;
            if (bondAmount > 0) {
                kyroToken.safeTransferFrom(msg.sender, address(this), bondAmount);
            }
        }

        pool = Clones.clone(isToken ? tokenPoolImpl : earningsPoolImpl);

        uint256 lockTime = req.reportTime - LOCK_LEAD_TIME;
        uint256 openTime = req.publicOpenTime == 0 ? block.timestamp : req.publicOpenTime;

        IKyroPool.PoolInitParams memory params = IKyroPool.PoolInitParams({
            ticker: req.ticker,
            company: req.company,
            sector: req.sector,
            reportTime: req.reportTime,
            lockTime: lockTime,
            publicOpenTime: openTime,
            dataSource: req.dataSource,
            consensusEps: req.consensusEps,
            settlementToken: isToken ? address(kyroToken) : address(usdcToken),
            protocolFeeBps: protocolFeeBps,
            factory: address(this),
            registry: address(tierRegistry),
            rewardsManager: address(rewardsManager),
            resolutionModule: address(resolutionModule),
            treasury: treasury,
            creator: msg.sender,
            isCommunityCreated: !isTeam
        });

        if (isToken) {
            TokenPool(pool).initialize(params);
        } else {
            EarningsPool(pool).initialize(params);
        }

        isPool[pool] = true;
        _allPools.push(pool);

        if (bondAmount > 0) {
            creatorBonds[pool] = BondRecord({creator: msg.sender, amount: bondAmount, resolved: false});
        }

        tierRegistry.registerPool(pool);
        rewardsManager.registerPool(pool);
        resolutionModule.registerPool(pool);

        emit KyroEvents.PoolCreated(pool, req.ticker, req.reportTime, lockTime, openTime, isToken, msg.sender);
    }

    /// @notice Returns or slashes a community creator's bond once the pool is settled or cancelled.
    function onPoolSettled(address pool, bool clean) external override nonReentrant {
        bool isAuth = hasRole(RESOLUTION_ROLE, msg.sender) || hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
            || (isPool[msg.sender] && msg.sender == pool && clean && IKyroPool(pool).state() == PoolState.Cancelled);
        if (!isAuth) revert Unauthorized();

        BondRecord storage rec = creatorBonds[pool];
        if (rec.amount == 0 || rec.resolved) return;

        rec.resolved = true;
        uint256 amount = rec.amount;
        address creator = rec.creator;

        if (clean) {
            kyroToken.safeTransfer(creator, amount);
        } else {
            kyroToken.safeTransfer(treasury, amount);
        }

        emit CreatorBondResolved(pool, creator, amount, clean);
    }

    /// @notice Pauses new bet placement only. Never pauses claims, refunds, unlocks, or bonus claims.
    function setBettingPaused(bool paused) external onlyRole(PAUSER_ROLE) {
        bettingPaused = paused;
        emit BettingPausedSet(paused);
    }

    function setProtocolFeeBps(uint256 newFeeBps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newFeeBps > MAX_FEE_BPS) revert FeeExceedsCap();
        protocolFeeBps = newFeeBps;
        emit ProtocolFeeUpdated(newFeeBps);
    }

    function setMarketCreationBond(uint256 newBond) external onlyRole(DEFAULT_ADMIN_ROLE) {
        marketCreationBond = newBond;
        emit MarketCreationBondUpdated(newBond);
    }

    function setImplementations(address earningsImpl_, address tokenImpl_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (earningsImpl_ == address(0) || tokenImpl_ == address(0)) revert ZeroAddress();
        earningsPoolImpl = earningsImpl_;
        tokenPoolImpl = tokenImpl_;
        emit ImplementationsUpdated(earningsImpl_, tokenImpl_);
    }

    function getAllPools() external view returns (address[] memory) {
        return _allPools;
    }

    function poolCount() external view returns (uint256) {
        return _allPools.length;
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
