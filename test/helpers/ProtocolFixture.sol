// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Test} from "forge-std/Test.sol";

import {UniswapV3Factory} from "../../contracts/core/UniswapV3Factory.sol";
import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {Position} from "../../contracts/core/libraries/Position.sol";
import {UniswapV3LimitOrders} from "../../contracts/periphery/UniswapV3LimitOrders.sol";
import {UniswapV3Manager} from "../../contracts/periphery/UniswapV3Manager.sol";
import {UniswapV3NFTManager} from "../../contracts/periphery/UniswapV3NFTManager.sol";
import {UniswapV3Quoter} from "../../contracts/periphery/UniswapV3Quoter.sol";
import {ERC20Mintable} from "./ERC20Mintable.sol";

abstract contract ProtocolFixture is Test {
	uint160 private constant THIRD_OF_ADDRESS_SPACE = type(uint160).max / 3 + 1;

	uint24 internal constant FEE = 3000;
	int24 internal constant TICK_4000 = 82920;
	int24 internal constant TICK_4545 = 84240;
	int24 internal constant TICK_4996 = 85140;
	int24 internal constant TICK_5000 = 85200;
	int24 internal constant TICK_5500 = 86100;
	int24 internal constant TICK_6250 = 87420;

	ERC20Mintable internal weth;
	ERC20Mintable internal usdc;
	ERC20Mintable internal uni;
	UniswapV3Factory internal factory;
	UniswapV3Manager internal manager;
	UniswapV3NFTManager internal nftManager;
	UniswapV3Quoter internal quoter;
	UniswapV3LimitOrders internal limitOrders;

	/// Deploys the tokens and all protocol contracts.
	function setUp() public virtual
	{
		weth = _deployToken("WETH", 0);
		usdc = _deployToken("USDC", 1);
		uni = _deployToken("UNI", 2);

		factory = new UniswapV3Factory();
		manager = new UniswapV3Manager(address(factory));
		nftManager = new UniswapV3NFTManager(address(factory));
		quoter = new UniswapV3Quoter(address(factory));
		limitOrders = new UniswapV3LimitOrders(address(manager));
	}

	/// Creates a pool and sets its starting price, given as token1 per token0.
	function _createPool(ERC20Mintable tokenA, ERC20Mintable tokenB, uint24 fee, uint256 price) internal returns (UniswapV3Pool pool)
	{
		pool = UniswapV3Pool(factory.createPool(address(tokenA), address(tokenB), fee));
		pool.initialize(_sqrtPrice(price));
	}

	/// Creates a user who holds every token and has approved both managers and the order book.
	function _createUser(string memory name) internal returns (address user)
	{
		user = makeAddr(name);
		ERC20Mintable[3] memory tokens = [weth, usdc, uni];

		vm.startPrank(user);
		for (uint256 i = 0; i < tokens.length; ++i) {
			tokens[i].mint(user, 1_000_000 ether);
			tokens[i].approve(address(manager), type(uint256).max);
			tokens[i].approve(address(nftManager), type(uint256).max);
			tokens[i].approve(address(limitOrders), type(uint256).max);
		}
		vm.stopPrank();
	}

	/// Returns the liquidity of a position in a pool.
	function _positionLiquidity(
		UniswapV3Pool pool,
		address owner,
		int24 lowerTick,
		int24 upperTick
	) internal view returns (uint128 liquidity)
	{
		(liquidity, , , , ) = pool.positions(Position.key(owner, lowerTick, upperTick));
	}

	/// Returns the square root of a whole number price in the number format of the pool.
	function _sqrtPrice(uint256 price) internal pure returns (uint160)
	{
		return uint160(Math.sqrt(price << 128) << 32);
	}

	/// Deploys a token in a chosen third of the address space, which fixes its place in every pair.
	function _deployToken(string memory symbol, uint160 third) private returns (ERC20Mintable token)
	{
		do {
			token = new ERC20Mintable(symbol);
		} while (uint160(address(token)) / THIRD_OF_ADDRESS_SPACE != third);
	}
}
