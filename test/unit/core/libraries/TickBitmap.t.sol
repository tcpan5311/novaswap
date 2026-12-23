// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {TickBitmap} from "../../../../contracts/core/libraries/TickBitmap.sol";

contract TickBitmapTest is Test {
	using TickBitmap for mapping(int16 => uint256);

	mapping(int16 => uint256) private bitmap;

	/// Marks a few ticks in different words as used.
	function setUp() public
	{
		int24[10] memory ticks = [int24(-200), -55, -4, 70, 78, 84, 139, 240, 535, 1024];
		for (uint256 i = 0; i < ticks.length; ++i) {
			bitmap.flipTick(ticks[i], 1);
		}
	}

	/// Finds the next used tick to the right, or the end of the word when there is none.
	function testSearchUp() public view
	{
		_assertNext(78, false, 84, true);
		_assertNext(-55, false, -4, true);
		_assertNext(77, false, 78, true);
		_assertNext(-56, false, -55, true);
		_assertNext(255, false, 511, false);
		_assertNext(-257, false, -200, true);
		_assertNext(508, false, 511, false);
		_assertNext(383, false, 511, false);
		_assertNext(1023, false, 1024, true);
	}

	/// Finds the next used tick to the left, starting with the tick itself, or the start of the word.
	function testSearchDown() public view
	{
		_assertNext(78, true, 78, true);
		_assertNext(79, true, 78, true);
		_assertNext(258, true, 256, false);
		_assertNext(256, true, 256, false);
		_assertNext(72, true, 70, true);
		_assertNext(-257, true, -512, false);
		_assertNext(1023, true, 768, false);
		_assertNext(900, true, 768, false);
		_assertNext(1279, true, 1024, true);
	}

	/// Counts in steps of the tick spacing and rounds negative ticks down.
	function testSearchWithTickSpacing() public
	{
		bitmap.flipTick(-887220, 60);

		(int24 next, bool initialized) = bitmap.nextInitializedTickWithinOneWord(-887161, 60, true);
		assertEq(next, -887220);
		assertTrue(initialized);

		(next, initialized) = bitmap.nextInitializedTickWithinOneWord(-887221, 60, false);
		assertEq(next, -887220);
		assertTrue(initialized);
	}

	/// Clears a tick when it is flipped a second time and leaves its neighbours alone.
	function testFlipTwiceClearsATick() public
	{
		bitmap.flipTick(78, 1);

		_assertNext(79, true, 70, true);
		_assertNext(77, false, 84, true);
	}

	/// Refuses ticks that are not a multiple of the spacing.
	function testFlipRejectsUnspacedTicks() public
	{
		vm.expectRevert(bytes(""));
		this.flip(61, 60);

		vm.expectRevert(bytes(""));
		this.flip(-1, 10);
	}

	/// Never skips a used tick, whichever tick the search starts from and in either direction.
	function testFuzzSearchFindsTheNearestTick(int24 used, int24 from, bool lte) public
	{
		used = int24(bound(used, -5000, 5000));
		from = int24(bound(from, -5000, 5000));
		delete bitmap[int16(used >> 8)];
		bitmap.flipTick(used, 1);

		(int24 next, bool initialized) = bitmap.nextInitializedTickWithinOneWord(from, 1, lte);

		if (lte) {
			assertTrue(next <= from && from - next < 256);
			if (used <= from && used >= next) assertTrue(initialized);
		} else {
			assertTrue(next > from && next - from <= 256);
			if (used > from && used <= next) assertTrue(initialized);
		}
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function flip(int24 tick, int24 tickSpacing) external
	{
		bitmap.flipTick(tick, tickSpacing);
	}

	/// Checks the result of one search with a spacing of one.
	function _assertNext(int24 tick, bool lte, int24 expectedNext, bool expectedInitialized) private view
	{
		(int24 next, bool initialized) = bitmap.nextInitializedTickWithinOneWord(tick, 1, lte);

		assertEq(next, expectedNext);
		assertEq(initialized, expectedInitialized);
	}
}
