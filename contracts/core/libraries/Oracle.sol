// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

library Oracle {
	struct Observation {
		uint32 timestamp;
		int56 tickCumulative;
		bool initialized;
	}

	/// Stores the first observation and returns the starting number of slots in use and in reserve.
	function initialize(
		Observation[65535] storage self,
		uint32 time
	) internal returns (uint16 cardinality, uint16 cardinalityNext)
	{
		self[0] = Observation({timestamp: time, tickCumulative: 0, initialized: true});
		return (1, 1);
	}

	/// Stores one observation per timestamp and uses reserved slots once the current ones are full.
	function write(
		Observation[65535] storage self,
		uint16 index,
		uint32 timestamp,
		int24 tick,
		uint16 cardinality,
		uint16 cardinalityNext
	) internal returns (uint16 indexUpdated, uint16 cardinalityUpdated)
	{
		Observation memory last = self[index];
		if (last.timestamp == timestamp) return (index, cardinality);

		cardinalityUpdated = cardinalityNext > cardinality && index == cardinality - 1 ? cardinalityNext : cardinality;
		indexUpdated = (index + 1) % cardinalityUpdated;
		self[indexUpdated] = _extend(last, timestamp, tick);
	}

	/// Reserves observation slots ahead of use and returns the new limit.
	function grow(Observation[65535] storage self, uint16 current, uint16 next) internal returns (uint16)
	{
		if (next <= current) return current;

		for (uint16 i = current; i < next; ++i) {
			self[i].timestamp = 1;
		}

		return next;
	}

	/// Returns the cumulative tick as it was at each of the given numbers of seconds ago.
	function observe(
		Observation[65535] storage self,
		uint32 time,
		uint32[] memory secondsAgos,
		int24 tick,
		uint16 index,
		uint16 cardinality
	) internal view returns (int56[] memory tickCumulatives)
	{
		tickCumulatives = new int56[](secondsAgos.length);

		for (uint256 i = 0; i < secondsAgos.length; ++i) {
			tickCumulatives[i] = observeSingle(self, time, secondsAgos[i], tick, index, cardinality);
		}
	}

	/// Returns the cumulative tick as it was a number of seconds ago.
	function observeSingle(
		Observation[65535] storage self,
		uint32 time,
		uint32 secondsAgo,
		int24 tick,
		uint16 index,
		uint16 cardinality
	) internal view returns (int56 tickCumulative)
	{
		if (secondsAgo == 0) {
			Observation memory last = self[index];
			return last.timestamp == time ? last.tickCumulative : _extend(last, time, tick).tickCumulative;
		}

		uint32 target;
		unchecked {
			target = time - secondsAgo;
		}

		(Observation memory beforeOrAt, Observation memory atOrAfter) =
			_getSurroundingObservations(self, time, target, tick, index, cardinality);

		return _interpolate(beforeOrAt, atOrAfter, target);
	}

	/// Returns the cumulative tick at a time that lies on or between two observations.
	function _interpolate(
		Observation memory beforeOrAt,
		Observation memory atOrAfter,
		uint32 target
	) private pure returns (int56)
	{
		if (target == beforeOrAt.timestamp) return beforeOrAt.tickCumulative;

		int56 duration = int56(uint56(_elapsed(beforeOrAt.timestamp, atOrAfter.timestamp)));
		int56 offset = int56(uint56(_elapsed(beforeOrAt.timestamp, target)));
		int56 averageTick = (atOrAfter.tickCumulative - beforeOrAt.tickCumulative) / duration;

		return beforeOrAt.tickCumulative + averageTick * offset;
	}

	/// Returns the observations on both sides of a time, extending the newest one when the time lies after it.
	function _getSurroundingObservations(
		Observation[65535] storage self,
		uint32 time,
		uint32 target,
		int24 tick,
		uint16 index,
		uint16 cardinality
	) private view returns (Observation memory beforeOrAt, Observation memory atOrAfter)
	{
		beforeOrAt = self[index];
		if (_lte(time, beforeOrAt.timestamp, target)) return (beforeOrAt, _extend(beforeOrAt, target, tick));

		beforeOrAt = self[(index + 1) % cardinality];
		if (!beforeOrAt.initialized) beforeOrAt = self[0];
		require(_lte(time, beforeOrAt.timestamp, target), "OLD");

		return _binarySearch(self, time, target, index, cardinality);
	}

	/// Searches the stored observations for the two neighbours of a time that is known to lie between them.
	function _binarySearch(
		Observation[65535] storage self,
		uint32 time,
		uint32 target,
		uint16 index,
		uint16 cardinality
	) private view returns (Observation memory beforeOrAt, Observation memory atOrAfter)
	{
		uint256 left = (index + 1) % cardinality;
		uint256 right = left + cardinality - 1;

		while (true) {
			uint256 middle = (left + right) / 2;
			beforeOrAt = self[middle % cardinality];

			if (!beforeOrAt.initialized) {
				left = middle + 1;
				continue;
			}

			atOrAfter = self[(middle + 1) % cardinality];
			bool startsInTime = _lte(time, beforeOrAt.timestamp, target);
			if (startsInTime && _lte(time, target, atOrAfter.timestamp)) break;

			if (startsInTime) left = middle + 1;
			else right = middle - 1;
		}
	}

	/// Extends an observation to a later time, assuming the tick did not change in between.
	function _extend(Observation memory last, uint32 timestamp, int24 tick) private pure returns (Observation memory)
	{
		return Observation({
			timestamp: timestamp,
			tickCumulative: last.tickCumulative + int56(tick) * int56(uint56(_elapsed(last.timestamp, timestamp))),
			initialized: true
		});
	}

	/// Returns the seconds between two timestamps, the second of which may have wrapped around.
	function _elapsed(uint32 from, uint32 to) private pure returns (uint32)
	{
		unchecked {
			return to - from;
		}
	}

	/// Compares two timestamps that are not later than the given time, allowing for one wrap around.
	function _lte(uint32 time, uint32 a, uint32 b) private pure returns (bool)
	{
		uint256 adjustedA = a > time ? a : a + 2 ** 32;
		uint256 adjustedB = b > time ? b : b + 2 ** 32;

		return adjustedA <= adjustedB;
	}
}
