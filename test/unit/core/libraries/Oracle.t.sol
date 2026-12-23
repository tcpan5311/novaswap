// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {Oracle} from "../../../../contracts/core/libraries/Oracle.sol";

contract OracleTest is Test {
	using Oracle for Oracle.Observation[65535];

	Oracle.Observation[65535] private observations;
	uint16 private index;
	uint16 private cardinality;
	uint16 private cardinalityNext;
	int24 private tick;

	/// Extends a single observation to the present and refuses to look further back.
	function testObserveWithOneObservation() public
	{
		_start(5, 2, 1);

		_assertCumulative(5, 0, 0);
		_assertCumulative(8, 0, 6);
		_assertCumulative(8, 1, 4);
		_assertCumulative(8, 3, 0);

		vm.expectRevert(bytes("OLD"));
		this.observeSingle(8, 4);
	}

	/// Interpolates between two observations and extends the newest one.
	function testObserveBetweenTwoObservations() public
	{
		_start(5, -5, 2);
		_changeTick(9, 1);

		_assertCumulative(9, 0, -20);
		_assertCumulative(16, 0, -13);
		_assertCumulative(16, 7, -20);
		_assertCumulative(16, 9, -10);
		_assertCumulative(16, 11, 0);
	}

	/// Finds the right neighbours after the newest observation has taken the first slot again.
	function testObserveAfterReusingTheFirstSlot() public
	{
		_start(5, -5, 2);
		_changeTick(9, 1);
		_changeTick(12, -5);

		assertEq(index, 0);
		_assertCumulative(12, 0, -17);
		_assertCumulative(19, 0, -52);
		_assertCumulative(19, 9, -19);
		_assertCumulative(19, 10, -20);

		vm.expectRevert(bytes("OLD"));
		this.observeSingle(19, 11);
	}

	/// Reads the oldest observation exactly when the slot in front of it is still empty.
	function testObserveTheOldestNextToAnEmptySlot() public
	{
		_start(5, 7, 2);
		_changeTick(8, 4);
		_changeTick(10, 1);
		cardinalityNext = observations.grow(cardinalityNext, 6);
		_changeTick(14, 2);
		_changeTick(15, 3);

		assertEq(index, 2);
		assertEq(cardinality, 6);
		_assertCumulative(20, 10, 29);
		_assertCumulative(20, 7, 32);

		vm.expectRevert(bytes("OLD"));
		this.observeSingle(20, 11);
	}

	/// Answers several moments in one call while some of the reserved slots are still empty.
	function testObserveSeveralMoments() public
	{
		_start(5, 2, 4);
		_changeTick(18, 6);
		uint32[] memory secondsAgos = new uint32[](6);
		(secondsAgos[0], secondsAgos[1], secondsAgos[2]) = (0, 3, 8);
		(secondsAgos[3], secondsAgos[4], secondsAgos[5]) = (13, 15, 18);

		int56[] memory cumulatives = observations.observe(23, secondsAgos, tick, index, cardinality);

		assertEq(cumulatives[0], 56);
		assertEq(cumulatives[1], 38);
		assertEq(cumulatives[2], 20);
		assertEq(cumulatives[3], 10);
		assertEq(cumulatives[4], 6);
		assertEq(cumulatives[5], 0);
	}

	/// Stores one observation per timestamp and takes reserved slots into use only when the others are full.
	function testWriteUsesSlotsInOrder() public
	{
		_start(5, 1, 1);
		cardinalityNext = observations.grow(1, 3);

		_changeTick(5, 2);
		assertEq(index, 0);
		assertEq(cardinality, 1);

		_changeTick(6, 3);
		assertEq(index, 1);
		assertEq(cardinality, 3);

		_changeTick(7, 4);
		_changeTick(8, 5);
		assertEq(index, 0);
		assertEq(cardinality, 3);
	}

	/// Waits until the current cycle is complete before it uses slots that were reserved halfway through.
	function testWriteFinishesACycleBeforeGrowing() public
	{
		_start(5, 1, 3);
		_changeTick(6, 2);
		_changeTick(7, 3);
		_changeTick(8, 4);
		cardinalityNext = observations.grow(cardinalityNext, 5);

		uint16[4] memory expectedIndexes = [uint16(1), 2, 3, 4];
		uint16[4] memory expectedCardinalities = [uint16(3), 3, 5, 5];
		for (uint32 i = 0; i < 4; ++i) {
			_changeTick(9 + i, 5);
			assertEq(index, expectedIndexes[i]);
			assertEq(cardinality, expectedCardinalities[i]);
		}
	}

	/// Prepares exactly the reserved slots, without making them look like observations.
	function testGrowPreparesTheReservedSlots() public
	{
		_start(5, 1, 1);

		assertEq(observations.grow(1, 4), 4);
		assertEq(observations[0].timestamp, 5);
		for (uint256 i = 1; i < 4; ++i) {
			assertEq(observations[i].timestamp, 1);
			assertFalse(observations[i].initialized);
		}
		assertEq(observations[4].timestamp, 0);

		assertEq(observations.grow(4, 2), 4);
	}

	/// Keeps counting correctly when the 32 bit clock starts again from zero.
	function testHistorySurvivesTheClockWrappingAround() public
	{
		_start(type(uint32).max - 9, 2, 3);
		_changeTick(5, 7);
		_assertCumulative(5, 0, 30);
		_assertCumulative(5, 10, 10);

		_changeTick(15, 1);
		_assertCumulative(20, 0, 105);
		_assertCumulative(20, 10, 65);
		_assertCumulative(20, 15, 30);
		_assertCumulative(20, 25, 10);
		_assertCumulative(20, 30, 0);

		vm.expectRevert(bytes("OLD"));
		this.observeSingle(20, 31);
	}

	/// Reports the same history as a plain sum over time, for any sequence of ticks and pauses.
	function testFuzzHistoryMatchesAPlainSum(uint256 seed, uint16 slots) public
	{
		uint32[10] memory times;
		int56[10] memory sums;
		times[0] = 1000;
		_start(times[0], int24(int256(seed % 1000)) - 500, uint16(bound(slots, 1, 50)));

		for (uint256 i = 1; i < times.length; ++i) {
			seed = uint256(keccak256(abi.encode(seed)));
			uint32 pause = uint32(1 + seed % 500);
			times[i] = times[i - 1] + pause;
			sums[i] = sums[i - 1] + int56(tick) * int56(uint56(pause));
			_changeTick(times[i], int24(int256((seed >> 128) % 1000)) - 500);
		}

		uint32 time = times[9] + 77;
		_assertCumulative(time, 0, sums[9] + int56(tick) * 77);

		uint256 oldest = times.length > cardinality ? times.length - cardinality : 0;
		for (uint256 i = oldest; i < times.length; ++i) {
			_assertCumulative(time, time - times[i], sums[i]);
			if (i == oldest) continue;

			int56 tickBefore = (sums[i] - sums[i - 1]) / int56(uint56(times[i] - times[i - 1]));
			_assertCumulative(time, time - times[i] + 1, sums[i] - tickBefore);
		}
	}

	/// Reads the history in a separate call, so that a test can expect it to fail.
	function observeSingle(uint32 time, uint32 secondsAgo) external view returns (int56)
	{
		return observations.observeSingle(time, secondsAgo, tick, index, cardinality);
	}

	/// Starts the history at a time and tick with room for a number of observations.
	function _start(uint32 time, int24 startTick, uint16 slots) private
	{
		(cardinality, cardinalityNext) = observations.initialize(time);
		cardinalityNext = observations.grow(cardinalityNext, slots);
		tick = startTick;
	}

	/// Records the time spent at the current tick and moves on to another one.
	function _changeTick(uint32 time, int24 newTick) private
	{
		(index, cardinality) = observations.write(index, time, tick, cardinality, cardinalityNext);
		tick = newTick;
	}

	/// Checks the cumulative tick reported for a number of seconds before the given time.
	function _assertCumulative(uint32 time, uint32 secondsAgo, int56 expected) private view
	{
		assertEq(observations.observeSingle(time, secondsAgo, tick, index, cardinality), expected);
	}
}
