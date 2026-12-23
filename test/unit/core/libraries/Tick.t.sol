// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {Tick} from "../../../../contracts/core/libraries/Tick.sol";
import {IUniswapV3Pool} from "../../../../contracts/interfaces/IUniswapV3Pool.sol";

contract TickTest is Test {
	using Tick for mapping(int24 => Tick.Info);

	uint128 private constant NO_LIMIT = type(uint128).max;

	mapping(int24 => Tick.Info) private ticks;

	/// Reports a change of use only when a tick gains its first or loses its last liquidity.
	function testUpdateReportsWhenATickChangesUse() public
	{
		assertTrue(ticks.update(0, 0, 5, 0, 0, false, NO_LIMIT));
		assertFalse(ticks.update(0, 0, 3, 0, 0, false, NO_LIMIT));
		assertFalse(ticks.update(0, 0, -7, 0, 0, false, NO_LIMIT));
		assertTrue(ticks.update(0, 0, -1, 0, 0, false, NO_LIMIT));
	}

	/// Adds net liquidity at the lower end of a range and subtracts it at the upper end.
	function testUpdateTracksGrossAndNetLiquidity() public
	{
		ticks.update(0, 0, 2, 0, 0, false, NO_LIMIT);
		ticks.update(0, 0, 1, 0, 0, true, NO_LIMIT);
		ticks.update(0, 0, 3, 0, 0, true, NO_LIMIT);
		ticks.update(0, 0, 1, 0, 0, false, NO_LIMIT);

		assertEq(ticks[0].liquidityGross, 7);
		assertEq(ticks[0].liquidityNet, -1);
	}

	/// Assumes that all earlier fees were earned below a tick that is first used at or under the current one.
	function testUpdateRecordsFeesForNewTicks() public
	{
		ticks.update(1, 1, 1, 10, 20, false, NO_LIMIT);
		ticks.update(1, 1, 1, 60, 70, false, NO_LIMIT);
		ticks.update(2, 1, 1, 10, 20, true, NO_LIMIT);

		assertEq(ticks[1].feeGrowthOutside0X128, 10);
		assertEq(ticks[1].feeGrowthOutside1X128, 20);
		assertEq(ticks[2].feeGrowthOutside0X128, 0);
		assertEq(ticks[2].feeGrowthOutside1X128, 0);
		assertTrue(ticks[1].initialized && ticks[2].initialized);
	}

	/// Fills a tick up to its limit and no further, counting ranges that start and end there.
	function testUpdateStopsAtTheLimit() public
	{
		this.addLiquidityAtTickZero(6, false);
		this.addLiquidityAtTickZero(4, true);

		vm.expectRevert(IUniswapV3Pool.TooMuchLiquidity.selector);
		this.addLiquidityAtTickZero(1, false);

		this.addLiquidityAtTickZero(-1, true);
		this.addLiquidityAtTickZero(1, false);
		assertEq(ticks[0].liquidityGross, 10);
	}

	/// Shares the largest possible liquidity among all usable ticks, like the official Uniswap V3 pools do.
	function testMaxLiquidityOfEveryFee() public pure
	{
		assertEq(Tick.maxLiquidity(1), 191757530477355301479181766273477);
		assertEq(Tick.maxLiquidity(10), 1917569901783203986719870431555990);
		assertEq(Tick.maxLiquidity(60), 11505743598341114571880798222544994);
		assertEq(Tick.maxLiquidity(200), 38350317471085141830651933667504588);
	}

	/// Moves the fee records to the other side of a tick, and back again on the second crossing.
	function testCrossFlipsTheFeeRecords() public
	{
		ticks.update(2, 3, 4, 1, 2, false, NO_LIMIT);

		assertEq(ticks.cross(2, 7, 9), 4);
		assertEq(ticks[2].feeGrowthOutside0X128, 6);
		assertEq(ticks[2].feeGrowthOutside1X128, 7);

		ticks.cross(2, 7, 9);
		assertEq(ticks[2].feeGrowthOutside0X128, 1);
		assertEq(ticks[2].feeGrowthOutside1X128, 2);
	}

	/// Crosses a tick correctly when the global fee counter has wrapped around in the meantime.
	function testCrossHandlesWrappedCounters() public
	{
		ticks.update(2, 3, 4, type(uint256).max - 3, type(uint256).max, false, NO_LIMIT);
		ticks.cross(2, 5, 5);

		assertEq(ticks[2].feeGrowthOutside0X128, 9);
		assertEq(ticks[2].feeGrowthOutside1X128, 6);
	}

	/// Counts all fees for a range around the current tick and none for a range on either side of it.
	function testFeeGrowthInsideUnusedTicks() public view
	{
		_assertFeeGrowthInside(0, 15, 15);
		_assertFeeGrowthInside(4, 0, 0);
		_assertFeeGrowthInside(-4, 0, 0);
	}

	/// Leaves out the fees earned below and above the range.
	function testFeeGrowthInsideLeavesOutOtherFees() public
	{
		ticks[-2].feeGrowthOutside0X128 = 2;
		ticks[-2].feeGrowthOutside1X128 = 3;
		ticks[2].feeGrowthOutside0X128 = 4;
		ticks[2].feeGrowthOutside1X128 = 1;

		_assertFeeGrowthInside(0, 9, 11);
		_assertFeeGrowthInside(-2, 9, 11);
		_assertFeeGrowthInside(1, 9, 11);
		_assertFeeGrowthInside(2, 2, type(uint256).max - 1);
		_assertFeeGrowthInside(-3, type(uint256).max - 1, 2);
	}

	/// Still measures growth correctly when the counter of a range starts below zero and wraps around.
	function testFeeGrowthInsideWrapsAround() public
	{
		ticks[-2].feeGrowthOutside0X128 = type(uint256).max - 3;
		ticks[-2].feeGrowthOutside1X128 = type(uint256).max - 2;
		ticks[2].feeGrowthOutside0X128 = 3;
		ticks[2].feeGrowthOutside1X128 = 5;

		_assertFeeGrowthInside(0, 16, 13);
	}

	/// Changes the liquidity of tick zero under a limit of 10, in a separate call that a test can expect to fail.
	function addLiquidityAtTickZero(int128 liquidityDelta, bool upper) external
	{
		ticks.update(0, 0, liquidityDelta, 0, 0, upper, 10);
	}

	/// Checks the fee growth between ticks -2 and 2 after a global growth of 15 in both tokens.
	function _assertFeeGrowthInside(int24 currentTick, uint256 expected0, uint256 expected1) private view
	{
		(uint256 inside0, uint256 inside1) = ticks.getFeeGrowthInside(-2, 2, currentTick, 15, 15);

		assertEq(inside0, expected0);
		assertEq(inside1, expected1);
	}
}
