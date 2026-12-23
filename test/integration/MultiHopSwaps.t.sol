// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {ERC20Mintable} from "../helpers/ERC20Mintable.sol";
import {RouteFixture} from "../helpers/RouteFixture.sol";

contract MultiHopSwapsTest is RouteFixture {
	/// Sells exact amounts through two pools, there and back.
	function testExactInputThroughTwoPools() public
	{
		assertEq(_checkExactInput(_twoPools(false), 3 ether), 1490.078588611385130821 ether);
		assertEq(_checkExactInput(_twoPools(true), 1_500 ether), 2.983899994701872222 ether);
	}

	/// Buys exact amounts through two pools, there and back.
	function testExactOutputThroughTwoPools() public
	{
		assertEq(_checkExactOutput(_twoPools(false), 9 ether), 0.01810855653266842 ether);
		assertEq(_checkExactOutput(_twoPools(true), 1 ether), 503.115420880084643882 ether);
	}

	/// Sells exact amounts through three pools, there and back.
	function testExactInputThroughThreePools() public
	{
		assertEq(_checkExactInput(_threePools(false), 3 ether), 1489.219708222488920424 ether);
		assertEq(_checkExactInput(_threePools(true), 1_500 ether), 2.982635287050912036 ether);
	}

	/// Buys exact amounts through three pools, there and back.
	function testExactOutputThroughThreePools() public
	{
		assertEq(_checkExactOutput(_threePools(false), 1_500 ether), 3.021732055594830382 ether);
		assertEq(_checkExactOutput(_threePools(true), 1 ether), 502.670777832324269954 ether);
	}

	/// Cancels the whole route when it misses the limit of the trader by a single unit.
	function testMultiHopLimitsApplyToTheWholeRoute() public
	{
		bytes memory path = _twoPools(false).path;
		(uint256 amountOut, , , ) = quoter.quoteExactInput(path, 3 ether);
		(uint256 amountIn, , , ) = quoter.quoteExactOutput(path, 9 ether);

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, amountOut));
		vm.prank(trader);
		manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: trader,
			amountIn: 3 ether,
			minAmountOut: amountOut + 1
		}));

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooMuchRequested.selector, amountIn, amountIn - 1));
		vm.prank(trader);
		manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: path,
			recipient: trader,
			amountOut: 9 ether,
			maxAmountIn: amountIn - 1
		}));
	}

	/// Swaps in every way through a pool whose price sits exactly on a tick.
	function testSwapsFromAPriceOnATick() public
	{
		uint256 snapshot = vm.snapshotState();
		_checkExactInput(_onePool(usdc, dai, STABLE_FEE), 100 ether);
		vm.revertToState(snapshot);
		_checkExactInput(_onePool(dai, usdc, STABLE_FEE), 100 ether);
		vm.revertToState(snapshot);
		_checkExactOutput(_onePool(usdc, dai, STABLE_FEE), 100 ether);
		vm.revertToState(snapshot);
		_checkExactOutput(_onePool(dai, usdc, STABLE_FEE), 100 ether);
	}

	/// Spends an input completely when the rounding of the fee leaves one unit over.
	function testExactInputSpendsTheRoundingRemainder() public
	{
		_checkExactInput(_onePool(weth, usdc, FEE), 0.500000000000000001 ether);
	}

	/// Delivers exactly the requested output where the smallest price change releases thousands of units.
	function testExactOutputInAVeryDeepPool() public
	{
		ERC20Mintable cheap = _deployTokenAbove(address(0), "CHEAP");
		ERC20Mintable dear = _deployTokenAbove(address(cheap), "DEAR");
		UniswapV3Pool pool = UniswapV3Pool(factory.createPool(address(cheap), address(dear), FEE));
		pool.initialize(TickMath.getSqrtRatioAtTick(-276300) + 1);
		cheap.mint(provider, 1e27);
		_fund(provider, cheap);
		_fund(provider, dear);
		_fund(trader, dear);
		_provide(cheap, dear, FEE, -279300, -273300, 1e27, 1e15);

		_checkExactOutput(_onePool(dear, cheap, FEE), 1.234567890123456789 ether);
	}

	/// Sells any amount through three pools in either direction.
	function testFuzzExactInput(uint256 amountIn, bool back) public
	{
		_checkExactInput(_threePools(back), bound(amountIn, 1e9, back ? 10_000 ether : 20 ether));
	}

	/// Buys any amount through three pools in either direction.
	function testFuzzExactOutput(uint256 amountOut, bool back) public
	{
		_checkExactOutput(_threePools(back), bound(amountOut, 1e6, back ? 20 ether : 10_000 ether));
	}
}
