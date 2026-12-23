// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {Oracle} from "../libraries/Oracle.sol";
import {PoolStorage} from "./PoolStorage.sol";

abstract contract PoolOracle is PoolStorage {
	using Oracle for Oracle.Observation[65535];

	/// Returns the cumulative tick as it was at each of the given numbers of seconds ago.
	function observe(uint32[] calldata secondsAgos) external view returns (int56[] memory tickCumulatives)
	{
		return observations.observe(
			_blockTimestamp(),
			secondsAgos,
			slot0.tick,
			slot0.observationIndex,
			slot0.observationCardinality
		);
	}

	/// Raises the number of price observations that the pool will store.
	function increaseObservationCardinalityNext(uint16 observationCardinalityNext) external
	{
		uint16 previous = slot0.observationCardinalityNext;
		uint16 updated = observations.grow(previous, observationCardinalityNext);
		if (updated == previous) return;

		slot0.observationCardinalityNext = updated;
		emit IncreaseObservationCardinalityNext(previous, updated);
	}
}
