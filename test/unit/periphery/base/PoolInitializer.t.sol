// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../../contracts/core/UniswapV3Pool.sol";
import {ILiquidityManagement} from "../../../../contracts/interfaces/base/ILiquidityManagement.sol";
import {IPoolInitializer} from "../../../../contracts/interfaces/base/IPoolInitializer.sol";
import {IUniswapV3Factory} from "../../../../contracts/interfaces/IUniswapV3Factory.sol";
import {IUniswapV3NFTManager} from "../../../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {ERC20Mintable} from "../../../helpers/ERC20Mintable.sol";
import {ProtocolFixture} from "../../../helpers/ProtocolFixture.sol";

contract PoolInitializerTest is ProtocolFixture {
	uint16 private constant SLOTS = 64;

	address private alice;

	/// Creates a user who holds every token.
	function setUp() public override
	{
		super.setUp();

		alice = _createUser("alice");
	}

	/// Creates a pool, sets its price, prepares its history and makes the first deposit in one transaction.
	function testCreatesAPoolWithItsFirstPosition() public
	{
		bytes[] memory calls = _firstDeposit(5000, 0.98 ether);

		vm.prank(alice);
		bytes[] memory results = nftManager.multicall(block.timestamp, calls);

		address created = factory.pools(address(weth), address(usdc), FEE);
		assertEq(abi.decode(results[0], (address)), created);
		assertEq(abi.decode(results[1], (uint256)), 0);
		_assertPool(created, 5000, SLOTS);
		assertEq(nftManager.ownerOf(0), alice);
		assertGt(UniswapV3Pool(created).liquidity(), 0);
	}

	/// Gives a price to a pool that somebody has created without one.
	function testSetsThePriceOfAPoolWithoutOne() public
	{
		address pool = factory.createPool(address(weth), address(usdc), FEE);

		assertEq(_prepare(weth, usdc, FEE, 5000, SLOTS), pool);

		_assertPool(pool, 5000, SLOTS);
	}

	/// Keeps the price of a pool that has one, and never shortens its history.
	function testKeepsThePriceOfAPool() public
	{
		address pool = address(_createPool(weth, usdc, FEE, 5000));

		_prepare(weth, usdc, FEE, 4000, SLOTS);
		_assertPool(pool, 5000, SLOTS);

		_prepare(weth, usdc, FEE, 4000, 1);
		_assertPool(pool, 5000, SLOTS);
	}

	/// Accepts the tokens in either order.
	function testAcceptsBothTokenOrders() public
	{
		address pool = _prepare(usdc, weth, FEE, 5000, SLOTS);

		assertEq(pool, factory.pools(address(weth), address(usdc), FEE));
		assertEq(_prepare(weth, usdc, FEE, 5000, SLOTS), pool);
		_assertPool(pool, 5000, SLOTS);
	}

	/// Cancels the first deposit when somebody else has created the pool with a different price in the meantime.
	function testProtectsTheFirstDepositFromAnotherPrice() public
	{
		bytes[] memory calls = _firstDeposit(5000, 0.98 ether);
		_createPool(weth, usdc, FEE, 4600);

		vm.expectPartialRevert(ILiquidityManagement.SlippageCheckFailed.selector);
		vm.prank(alice);
		nftManager.multicall(block.timestamp, calls);

		assertEq(nftManager.totalSupply(), 0);
	}

	/// Passes on the reason when the factory or the pool refuses a request.
	function testRejectsImpossiblePools() public
	{
		vm.expectRevert(IUniswapV3Factory.TokensMustBeDifferent.selector);
		_prepare(weth, weth, FEE, 5000, SLOTS);

		vm.expectRevert(IUniswapV3Factory.UnsupportedFee.selector);
		_prepare(weth, usdc, 1234, 5000, SLOTS);

		vm.expectRevert(bytes("R"));
		_prepare(weth, usdc, FEE, 0, SLOTS);
		assertEq(factory.pools(address(weth), address(usdc), FEE), address(0));
	}

	/// Prepares a pool as a user who has nothing to do with it.
	function _prepare(ERC20Mintable tokenA, ERC20Mintable tokenB, uint24 fee, uint256 price, uint16 slots) private returns (address)
	{
		return nftManager.createAndInitializePoolIfNecessary(_params(tokenA, tokenB, fee, price, slots));
	}

	/// Returns the calls that create the pool and deposit into it, with a minimum for the deposit of WETH.
	function _firstDeposit(uint256 price, uint256 amount0Min) private view returns (bytes[] memory calls)
	{
		calls = new bytes[](2);
		calls[0] = abi.encodeCall(nftManager.createAndInitializePoolIfNecessary, (_params(weth, usdc, FEE, price, SLOTS)));
		calls[1] = abi.encodeCall(nftManager.mint, (IUniswapV3NFTManager.MintParams({
			recipient: alice,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: 1 ether,
			amount1Desired: 5000 ether,
			amount0Min: amount0Min,
			amount1Min: 4900 ether
		})));
	}

	/// Checks the price of a pool and the number of past prices that it may store.
	function _assertPool(address pool, uint256 price, uint16 slots) private view
	{
		(uint160 sqrtPriceX96, , , , uint16 observationCardinalityNext) = UniswapV3Pool(pool).slot0();

		assertEq(sqrtPriceX96, _sqrtPrice(price));
		assertEq(observationCardinalityNext, slots);
	}

	/// Returns the description of a pool with a starting price.
	function _params(
		ERC20Mintable tokenA,
		ERC20Mintable tokenB,
		uint24 fee,
		uint256 price,
		uint16 slots
	) private pure returns (IPoolInitializer.CreatePoolParams memory)
	{
		return IPoolInitializer.CreatePoolParams({
			tokenA: address(tokenA),
			tokenB: address(tokenB),
			fee: fee,
			sqrtPriceX96: _sqrtPrice(price),
			observationCardinalityNext: slots
		});
	}
}
