// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {TickMath} from "../../../../contracts/core/libraries/TickMath.sol";

contract TickMathTest is Test {
	/// Returns the known prices at the limits of the range and at tick zero.
	function testPricesAtTheLimits() public pure
	{
		assertEq(TickMath.getSqrtRatioAtTick(TickMath.MIN_TICK), TickMath.MIN_SQRT_RATIO);
		assertEq(TickMath.getSqrtRatioAtTick(TickMath.MAX_TICK), TickMath.MAX_SQRT_RATIO);
		assertEq(TickMath.getSqrtRatioAtTick(0), 1 << 96);
		assertEq(TickMath.getTickAtSqrtRatio(TickMath.MIN_SQRT_RATIO), TickMath.MIN_TICK);
		assertEq(TickMath.getTickAtSqrtRatio(TickMath.MAX_SQRT_RATIO - 1), TickMath.MAX_TICK - 1);
	}

	/// Returns known prices for ticks that together use every factor of the calculation.
	function testPricesOfKnownTicks() public pure
	{
		assertEq(TickMath.getSqrtRatioAtTick(50), 79426470787362580746886972461);
		assertEq(TickMath.getSqrtRatioAtTick(100), 79625275426524748796330556128);
		assertEq(TickMath.getSqrtRatioAtTick(250), 80224679980005306637834519095);
		assertEq(TickMath.getSqrtRatioAtTick(500), 81233731461783161732293370115);
		assertEq(TickMath.getSqrtRatioAtTick(1000), 83290069058676223003182343270);
		assertEq(TickMath.getSqrtRatioAtTick(2500), 89776708723587163891445672585);
		assertEq(TickMath.getSqrtRatioAtTick(3000), 92049301871182272007977902845);
		assertEq(TickMath.getSqrtRatioAtTick(4000), 96768528593268422080558758223);
		assertEq(TickMath.getSqrtRatioAtTick(5000), 101729702841318637793976746270);
		assertEq(TickMath.getSqrtRatioAtTick(50000), 965075977353221155028623082916);
		assertEq(TickMath.getSqrtRatioAtTick(150000), 143194173941309278083010301478497);
		assertEq(TickMath.getSqrtRatioAtTick(250000), 21246587762933397357449903968194344);
		assertEq(TickMath.getSqrtRatioAtTick(500000), 5697689776495288729098254600827762987878);
		assertEq(TickMath.getSqrtRatioAtTick(738203), 847134979253254120489401328389043031315994541);
	}

	/// Finds the lower tick one unit below a tick, at prices where the first estimate is closest to being wrong.
	function testTicksOfHardPrices() public pure
	{
		assertEq(TickMath.getTickAtSqrtRatio(95232628891180431447092392716), 3679);
		assertEq(TickMath.getTickAtSqrtRatio(95285018623483412982728577122), 3690);
		assertEq(TickMath.getTickAtSqrtRatio(95337437176623146954738416487), 3701);
	}

	/// Fails for ticks and prices outside the supported range.
	function testRejectsValuesOutOfRange() public
	{
		int24[4] memory ticks = [TickMath.MIN_TICK - 1, TickMath.MAX_TICK + 1, type(int24).min, type(int24).max];
		for (uint256 i = 0; i < ticks.length; ++i) {
			vm.expectRevert(bytes("T"));
			this.priceAtTick(ticks[i]);
		}

		uint160[3] memory prices = [uint160(0), TickMath.MIN_SQRT_RATIO - 1, TickMath.MAX_SQRT_RATIO];
		for (uint256 i = 0; i < prices.length; ++i) {
			vm.expectRevert(bytes("R"));
			this.tickAtPrice(prices[i]);
		}
	}

	/// Finds a tick again from its own price, and the tick below it from the next lower price.
	function testFuzzTickRoundTrip(int24 tick) public pure
	{
		tick = int24(bound(tick, TickMath.MIN_TICK + 1, TickMath.MAX_TICK - 1));
		uint160 price = TickMath.getSqrtRatioAtTick(tick);

		assertEq(TickMath.getTickAtSqrtRatio(price), tick);
		assertEq(TickMath.getTickAtSqrtRatio(price - 1), tick - 1);
	}

	/// Places any price between the prices of its tick and the next one.
	function testFuzzPriceLiesWithinItsTick(uint160 price) public pure
	{
		price = uint160(bound(price, TickMath.MIN_SQRT_RATIO, TickMath.MAX_SQRT_RATIO - 1));
		int24 tick = TickMath.getTickAtSqrtRatio(price);

		assertLe(TickMath.getSqrtRatioAtTick(tick), price);
		assertGt(TickMath.getSqrtRatioAtTick(tick + 1), price);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function priceAtTick(int24 tick) external pure returns (uint160)
	{
		return TickMath.getSqrtRatioAtTick(tick);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function tickAtPrice(uint160 price) external pure returns (int24)
	{
		return TickMath.getTickAtSqrtRatio(price);
	}
}
