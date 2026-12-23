// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Pool} from "../../../contracts/interfaces/IUniswapV3Pool.sol";
import {PoolFixture} from "../../helpers/PoolFixture.sol";

contract PoolSwapTest is PoolFixture {
	struct ExpectedSwap {
		int256 amount0;
		int256 amount1;
		uint160 sqrtPriceX96;
		int24 tick;
		uint128 liquidity;
		uint256 feeGrowth0X128;
		uint256 feeGrowth1X128;
	}

	/// Buys token0 inside one range.
	function testBuyToken0InOneRange() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(false, 42 ether, _sqrtPrice(5004), ExpectedSwap({
			amount0: -0.008371593947078467 ether,
			amount1: 42 ether,
			sqrtPriceX96: 5604422590555458105735383351329,
			tick: 85183,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 27727650748765949686643356806934465
		}));
	}

	/// Buys token0 from two equal ranges, which halves the price impact.
	function testBuyToken0InTwoEqualRanges() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(false, 42 ether, _sqrtPrice(5002), ExpectedSwap({
			amount0: -0.008373196666644048 ether,
			amount1: 42 ether,
			sqrtPriceX96: 5603349844017036048802233057296,
			tick: 85180,
			liquidity: 2 * liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 13863825374382974843321678403467232
		}));
	}

	/// Buys token0 across two ranges that touch each other.
	function testBuyToken0AcrossAdjacentRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_5500, TICK_6250, 1 ether, 5000 ether);

		_assertSwap(false, 10000 ether, _sqrtPrice(6106), ExpectedSwap({
			amount0: -1.806151062659754714 ether,
			amount1: 9938.146841864722991247 ether,
			sqrtPriceX96: 6190959796047061453084569894912,
			tick: 87174,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 7607942642143955456943817214090051843
		}));
	}

	/// Buys token0 across two ranges that overlap in part.
	function testBuyToken0AcrossOverlappingRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_5000, TICK_6250, 1 ether, 5000 ether);

		_assertSwap(false, 10000 ether, _sqrtPrice(6056), ExpectedSwap({
			amount0: -1.846400936777913632 ether,
			amount1: 9932.742771767366603035 ether,
			sqrtPriceX96: 6165559837476377838496291749888,
			tick: 87092,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 7279681885732197095096592710711050900
		}));
	}

	/// Buys token1 inside one range.
	function testBuyToken1InOneRange() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(true, 0.01337 ether, _sqrtPrice(4993), ExpectedSwap({
			amount0: 0.01337 ether,
			amount1: -66.608848079558229697 ether,
			sqrtPriceX96: 5598864267980327381293641469695,
			tick: 85164,
			liquidity: liquidity,
			feeGrowth0X128: 8826635488357160650248135250207,
			feeGrowth1X128: 0
		}));
	}

	/// Buys token1 from two equal ranges, which halves the price impact.
	function testBuyToken1InTwoEqualRanges() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(true, 0.01337 ether, _sqrtPrice(4996), ExpectedSwap({
			amount0: 0.01337 ether,
			amount1: -66.629142854363394712 ether,
			sqrtPriceX96: 5600570162809008817738050929469,
			tick: 85170,
			liquidity: 2 * liquidity,
			feeGrowth0X128: 4413317744178580325124067625103,
			feeGrowth1X128: 0
		}));
	}

	/// Buys token1 across two ranges that touch each other.
	function testBuyToken1AcrossAdjacentRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_4000, TICK_4545, 1 ether, 5000 ether);

		_assertSwap(true, 2 ether, _sqrtPrice(4094), ExpectedSwap({
			amount0: 1.992510070712824953 ether,
			amount1: -9052.445703934334276104 ether,
			sqrtPriceX96: 5069364309721000022884193665024,
			tick: 83176,
			liquidity: liquidity,
			feeGrowth0X128: 1522240169177611694234867497214043,
			feeGrowth1X128: 0
		}));
	}

	/// Buys token1 across two ranges that overlap in part.
	function testBuyToken1AcrossOverlappingRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_4000, TICK_5000, 1 ether, 5000 ether);

		_assertSwap(true, 2 ether, _sqrtPrice(4128), ExpectedSwap({
			amount0: 1.996627649722534946 ether,
			amount1: -9282.88654631058073934 ether,
			sqrtPriceX96: 5090370906297125436716365119488,
			tick: 83259,
			liquidity: liquidity,
			feeGrowth0X128: 1456201564392000426097400539712801,
			feeGrowth1X128: 0
		}));
	}

	/// Delivers an exact output of token0 from two ranges and charges for it in token1.
	function testBuyExactToken0AcrossRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_5500, TICK_6250, 1 ether, 5000 ether);

		_assertSwap(false, -1.5 ether, TickMath.MAX_SQRT_RATIO - 1, ExpectedSwap({
			amount0: -1.5 ether,
			amount1: 8101.066032943061326644 ether,
			sqrtPriceX96: 6065810397289618036399758207785,
			tick: 86766,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 5990552748130066255587732092857627239
		}));
	}

	/// Delivers an exact output of token1 from two ranges and charges for it in token0.
	function testBuyExactToken1AcrossRanges() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 liquidity, , ) = _addLiquidity(TICK_4000, TICK_4545, 1 ether, 5000 ether);

		_assertSwap(true, -7500 ether, TickMath.MIN_SQRT_RATIO + 1, ExpectedSwap({
			amount0: 1.619959669449704453 ether,
			amount1: -7500 ether,
			sqrtPriceX96: 5175375798792500206587405232839,
			tick: 83590,
			liquidity: liquidity,
			feeGrowth0X128: 1194444911353154379033734064130222,
			feeGrowth1X128: 0
		}));
	}

	/// Stops buying token0 at the price limit and charges only for the part that was swapped.
	function testPriceLimitStopsBuyingToken0() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(false, 42 ether, _sqrtPrice(5003), ExpectedSwap({
			amount0: -0.006557492291469845 ether,
			amount1: 32.895984173313069971 ether,
			sqrtPriceX96: _sqrtPrice(5003),
			tick: 85182,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 21717341909394213709358341211545367
		}));
	}

	/// Stops buying token1 at the price limit and charges only for the part that was swapped.
	function testPriceLimitStopsBuyingToken1() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertSwap(true, 0.01337 ether, _sqrtPrice(4994), ExpectedSwap({
			amount0: 0.013172223319600129 ether,
			amount1: -65.624123301724744141 ether,
			sqrtPriceX96: _sqrtPrice(4994),
			tick: 85164,
			liquidity: liquidity,
			feeGrowth0X128: 8696066852157821093692702995967,
			feeGrowth1X128: 0
		}));
	}

	/// Starts every swap from the price and the fees that the previous one left behind.
	function testSwapsInBothDirectionsBuildOnEachOther() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_swap(true, 0.01337 ether);
		_swap(false, 55 ether);

		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();
		assertEq(sqrtPriceX96, 5601673842247623244689987477875);
		assertEq(tick, 85174);
		assertEq(pool.feeGrowthGlobal0X128(), 8826635488357160650248135250207);
		assertEq(pool.feeGrowthGlobal1X128(), 36310018837669696018223443437652275);
	}

	/// Restores the active liquidity when the price leaves a range and comes back to it.
	function testActiveLiquidityFollowsThePrice() public
	{
		(uint128 wide, , ) = _addLiquidity(TICK_4000, TICK_6250, 10 ether, 50_000 ether);
		(uint128 narrow, , ) = _addLiquidity(TICK_4996, TICK_5000, 1 ether, 5000 ether);
		assertEq(pool.liquidity(), wide + narrow);

		_swap(false, 10_000 ether);
		assertEq(pool.liquidity(), wide);

		_swap(true, 2 ether);
		assertEq(pool.liquidity(), wide + narrow);

		_swap(true, 3 ether);
		assertEq(pool.liquidity(), wide);
	}

	/// Stops exactly on a tick from above and below, with the tick on the side that the swap moved towards.
	function testSwapStopsExactlyOnATick() public
	{
		(uint128 wide, , ) = _addLiquidity(TICK_4000, TICK_6250, 10 ether, 50_000 ether);
		(uint128 narrow, , ) = _addLiquidity(TICK_4996, TICK_5000, 1 ether, 5000 ether);

		this.swapTo(true, 10 ether, TickMath.getSqrtRatioAtTick(TICK_4996));
		_assertTickAndLiquidity(TICK_4996 - 1, wide);

		_swap(true, 1);
		_assertTickAndLiquidity(TICK_4996 - 1, wide);

		this.swapTo(false, 50_000 ether, TickMath.getSqrtRatioAtTick(TICK_4996) + 1);
		_assertTickAndLiquidity(TICK_4996, wide + narrow);

		this.swapTo(false, 50_000 ether, TickMath.getSqrtRatioAtTick(TICK_5000));
		_assertTickAndLiquidity(TICK_5000, wide);
	}

	/// Keeps paying the right fees when the fee counters of the pool wrap around.
	function testFeesSurviveWrappedCounters() public
	{
		vm.store(address(pool), bytes32(uint256(0)), bytes32(type(uint256).max));
		vm.store(address(pool), bytes32(uint256(1)), bytes32(type(uint256).max));
		_addLiquidity(TICK_4545, TICK_5500, 10 ether, 50_000 ether);

		_swap(true, 1 ether);
		_swap(false, 4000 ether);
		pool.burn(TICK_4545, TICK_5500, 0);
		(uint128 fees0, uint128 fees1) = pool.collect(
			address(this),
			TICK_4545,
			TICK_5500,
			type(uint128).max,
			type(uint128).max
		);

		assertLt(pool.feeGrowthGlobal0X128(), type(uint256).max / 2);
		assertApproxEqAbs(fees0, 0.003 ether, 1);
		assertApproxEqAbs(fees1, 12 ether, 1);
	}

	/// Refuses swaps that would use up the liquidity, including one that would end exactly at its edge.
	function testSwapRejectsMoreThanThePoolHolds() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(false, 5300 ether, TickMath.MAX_SQRT_RATIO - 1);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(true, 1.1 ether, TickMath.MIN_SQRT_RATIO + 1);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(false, -1 ether, TickMath.MAX_SQRT_RATIO - 1);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(true, -5000 ether, TickMath.MIN_SQRT_RATIO + 1);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(false, 5300 ether, TickMath.getSqrtRatioAtTick(TICK_5500));
	}

	/// Refuses swaps in a pool that has a price but no active liquidity.
	function testSwapRejectsAnEmptyPool() public
	{
		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(true, 1, TickMath.MIN_SQRT_RATIO + 1);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		this.swapTo(false, 1, TickMath.MAX_SQRT_RATIO - 1);
	}

	/// Refuses price limits that lie behind the price or outside the supported range.
	function testSwapRejectsInvalidPriceLimits() public
	{
		uint160 price = _sqrtPrice(5000);

		vm.expectRevert(IUniswapV3Pool.InvalidPriceLimit.selector);
		this.swapTo(true, 1, price + 1);

		vm.expectRevert(IUniswapV3Pool.InvalidPriceLimit.selector);
		this.swapTo(true, 1, TickMath.MIN_SQRT_RATIO - 1);

		vm.expectRevert(IUniswapV3Pool.InvalidPriceLimit.selector);
		this.swapTo(false, 1, price - 1);

		vm.expectRevert(IUniswapV3Pool.InvalidPriceLimit.selector);
		this.swapTo(false, 1, TickMath.MAX_SQRT_RATIO + 1);
	}

	/// Changes nothing when the amount is zero or the price already sits at the limit.
	function testSwapOfNothingChangesNothing() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		ExpectedSwap memory unchanged = ExpectedSwap({
			amount0: 0,
			amount1: 0,
			sqrtPriceX96: _sqrtPrice(5000),
			tick: 85176,
			liquidity: liquidity,
			feeGrowth0X128: 0,
			feeGrowth1X128: 0
		});

		_assertSwap(true, 0, TickMath.MIN_SQRT_RATIO, unchanged);
		_assertSwap(false, 0, TickMath.MAX_SQRT_RATIO, unchanged);
		_assertSwap(true, 1 ether, _sqrtPrice(5000), unchanged);
		_assertSwap(false, 1 ether, _sqrtPrice(5000), unchanged);
	}

	/// Refuses swaps whose input does not arrive, in both directions.
	function testSwapRejectsMissingPayment() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(paysToken0, paysToken1) = (false, false);

		vm.expectRevert(IUniswapV3Pool.InsufficientInputAmount.selector);
		this.swapTo(true, 0.1 ether, TickMath.MIN_SQRT_RATIO + 1);

		vm.expectRevert(IUniswapV3Pool.InsufficientInputAmount.selector);
		this.swapTo(false, 100 ether, TickMath.MAX_SQRT_RATIO - 1);
	}

	/// Walks through more than 1,500 empty bitmap words in a single swap.
	function testSwapCrossesManyEmptyWords() public
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 100));
		pool.initialize(TickMath.getSqrtRatioAtTick(-199_999));
		pool.mint(address(this), -200_000, 200_000, 1e12, "");

		uint160 limit = TickMath.getSqrtRatioAtTick(199_999);
		pool.swap(address(this), false, type(int256).max, limit, "");

		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();
		assertEq(sqrtPriceX96, limit);
		assertEq(tick, 199_999);
	}

	/// Never lets a trader gain by swapping any amount and swapping the proceeds back.
	function testFuzzRoundTripNeverProfits(uint256 amount, bool zeroForOne) public
	{
		_addLiquidity(TICK_4000, TICK_6250, 10 ether, 50_000 ether);
		_addLiquidity(TICK_4996, TICK_5000, 1 ether, 5000 ether);
		int256 amountIn = int256(bound(amount, 1, zeroForOne ? 8 ether : 40_000 ether));

		(int256 first0, int256 first1) = _swap(zeroForOne, amountIn);
		int256 received = zeroForOne ? -first1 : -first0;
		vm.assume(received > 0);

		(int256 second0, int256 second1) = _swap(!zeroForOne, received);
		assertLt(zeroForOne ? -second0 : -second1, amountIn);
	}

	/// Moves the price no further than the current tick allows, for any swap in any direction.
	function testFuzzPriceMatchesTick(int256 amount, bool zeroForOne) public
	{
		_addLiquidity(TICK_4000, TICK_6250, 10 ether, 50_000 ether);
		_addLiquidity(TICK_4996, TICK_5000, 1 ether, 5000 ether);
		amount = bound(amount, zeroForOne ? -int256(40_000 ether) : -int256(8 ether), zeroForOne ? int256(8 ether) : int256(40_000 ether));

		_swap(zeroForOne, amount);

		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();
		assertGe(sqrtPriceX96, TickMath.getSqrtRatioAtTick(tick));
		assertLe(sqrtPriceX96, TickMath.getSqrtRatioAtTick(tick + 1));
	}

	/// Swaps up to a price limit in a separate call, so that a test can expect it to fail.
	function swapTo(bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96) external
	{
		pool.swap(address(this), zeroForOne, amountSpecified, sqrtPriceLimitX96, "");
	}

	/// Checks the current tick and the liquidity that is active there.
	function _assertTickAndLiquidity(int24 expectedTick, uint128 expectedLiquidity) private view
	{
		(, int24 tick, , , ) = pool.slot0();

		assertEq(tick, expectedTick);
		assertEq(pool.liquidity(), expectedLiquidity);
	}

	/// Runs a swap and checks its amounts, its event, the balances and the state of the pool.
	function _assertSwap(bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96, ExpectedSwap memory expected) private
	{
		address recipient = makeAddr("recipient");
		uint256 balance0 = weth.balanceOf(address(pool));
		uint256 balance1 = usdc.balanceOf(address(pool));

		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.Swap(
			address(this),
			recipient,
			expected.amount0,
			expected.amount1,
			expected.sqrtPriceX96,
			expected.liquidity,
			expected.tick
		);
		(int256 amount0, int256 amount1) = pool.swap(recipient, zeroForOne, amountSpecified, sqrtPriceLimitX96, "");

		assertEq(amount0, expected.amount0);
		assertEq(amount1, expected.amount1);
		assertEq(int256(weth.balanceOf(address(pool))), int256(balance0) + amount0);
		assertEq(int256(usdc.balanceOf(address(pool))), int256(balance1) + amount1);
		assertEq(weth.balanceOf(recipient), zeroForOne ? 0 : uint256(-amount0));
		assertEq(usdc.balanceOf(recipient), zeroForOne ? uint256(-amount1) : 0);
		assertEq(pool.liquidity(), expected.liquidity);
		assertEq(pool.feeGrowthGlobal0X128(), expected.feeGrowth0X128);
		assertEq(pool.feeGrowthGlobal1X128(), expected.feeGrowth1X128);

		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();
		assertEq(sqrtPriceX96, expected.sqrtPriceX96);
		assertEq(tick, expected.tick);
	}
}
