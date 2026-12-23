// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3Pool} from "../../../contracts/interfaces/IUniswapV3Pool.sol";
import {PoolFixture} from "../../helpers/PoolFixture.sol";

contract PoolOracleTest is PoolFixture {
	uint256 private start;

	/// Fills the pool with liquidity and notes the time of its first observation.
	function setUp() public override
	{
		super.setUp();
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		start = vm.getBlockTimestamp();
	}

	/// Starts with a single observation made at the moment the price is set.
	function testInitializeStoresTheFirstObservation() public view
	{
		_assertObservation(0, start, 0);
	}

	/// Overwrites the only slot when the tick changes in a later block, and never twice at the same time.
	function testSwapsOverwriteTheOnlyObservation() public
	{
		_swap(false, 100 ether);
		_assertObservation(0, start, 0);

		vm.warp(start + 6);
		_swap(true, 1 ether);
		_assertObservation(0, start + 6, 85194 * 6);

		vm.warp(start + 19);
		_swap(false, 100 ether);
		_assertObservation(0, start + 19, 85194 * 6 + 84301 * 13);
	}

	/// Keeps the last observation when a swap does not change the tick.
	function testSwapWithinATickStoresNothing() public
	{
		vm.warp(start + 100);
		_swap(false, 1e9);

		_assertObservation(0, start, 0);
	}

	/// Raises the number of stored observations, announces it once and never lowers it.
	function testObservationLimitOnlyGrows() public
	{
		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.IncreaseObservationCardinalityNext(1, 3);
		pool.increaseObservationCardinalityNext(3);

		vm.recordLogs();
		pool.increaseObservationCardinalityNext(2);
		pool.increaseObservationCardinalityNext(3);
		assertEq(vm.getRecordedLogs().length, 0);

		(, , , uint16 cardinality, uint16 cardinalityNext) = pool.slot0();
		assertEq(cardinality, 1);
		assertEq(cardinalityNext, 3);
	}

	/// Reconstructs the cumulative tick at, between and after stored observations.
	function testObserveReconstructsTheHistory() public
	{
		_recordHistory();

		_assertCumulativeTick(0, 1607059);
		_assertCumulativeTick(5, 1185554);
		_assertCumulativeTick(10, 764049);
		_assertCumulativeTick(13, 511146);
		_assertCumulativeTick(15, 340758);
		_assertCumulativeTick(17, 170370);
		_assertCumulativeTick(18, 85176);

		(, int24 tick, , , ) = pool.slot0();
		vm.warp(start + 29);
		_assertCumulativeTick(0, 1607059 + int56(tick) * 10);
		_assertCumulativeTick(4, 1607059 + int56(tick) * 6);
	}

	/// Wraps around to the first slot once all slots are in use and forgets the oldest observation.
	function testObservationsReuseTheOldestSlot() public
	{
		_recordHistory();

		(, , uint16 index, uint16 cardinality, ) = pool.slot0();
		assertEq(index, 0);
		assertEq(cardinality, 3);
		_assertObservation(0, start + 19, 1607059);
		_assertObservation(1, start + 1, 85176);
		_assertObservation(2, start + 6, 511146);

		uint32[] memory secondsAgos = new uint32[](1);
		secondsAgos[0] = 19;
		vm.expectRevert(bytes("OLD"));
		pool.observe(secondsAgos);
	}

	/// Makes room for three observations and fills them with three swaps.
	function _recordHistory() private
	{
		pool.increaseObservationCardinalityNext(3);

		vm.warp(start + 1);
		_swap(false, 100 ether);
		vm.warp(start + 6);
		_swap(true, 1 ether);
		vm.warp(start + 19);
		_swap(false, 100 ether);
	}

	/// Checks one stored observation.
	function _assertObservation(uint256 index, uint256 expectedTimestamp, int56 expectedCumulative) private view
	{
		(uint32 timestamp, int56 tickCumulative, bool initialized) = pool.observations(index);

		assertEq(timestamp, expectedTimestamp);
		assertEq(tickCumulative, expectedCumulative);
		assertTrue(initialized);
	}

	/// Checks the cumulative tick that the pool reports for a moment in the past.
	function _assertCumulativeTick(uint32 secondsAgo, int56 expected) private view
	{
		uint32[] memory secondsAgos = new uint32[](1);
		secondsAgos[0] = secondsAgo;

		assertEq(pool.observe(secondsAgos)[0], expected);
	}
}
