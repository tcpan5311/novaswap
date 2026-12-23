// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {Oracle} from "./libraries/Oracle.sol";
import {TickMath} from "./libraries/TickMath.sol";
import {PoolFlash} from "./pool/PoolFlash.sol";
import {PoolLiquidity} from "./pool/PoolLiquidity.sol";
import {PoolOracle} from "./pool/PoolOracle.sol";
import {PoolSwap} from "./pool/PoolSwap.sol";

contract UniswapV3Pool is PoolLiquidity, PoolSwap, PoolFlash, PoolOracle {
	using Oracle for Oracle.Observation[65535];

	/// Sets the starting price, which a pool needs before it accepts liquidity.
	function initialize(uint160 sqrtPriceX96) external
	{
		if (slot0.sqrtPriceX96 != 0) revert AlreadyInitialized();

		int24 tick = TickMath.getTickAtSqrtRatio(sqrtPriceX96);
		(uint16 cardinality, uint16 cardinalityNext) = observations.initialize(_blockTimestamp());

		slot0 = Slot0({
			sqrtPriceX96: sqrtPriceX96,
			tick: tick,
			observationIndex: 0,
			observationCardinality: cardinality,
			observationCardinalityNext: cardinalityNext
		});
	}
}
