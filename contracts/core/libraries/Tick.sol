// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";
import {LiquidityMath} from "./LiquidityMath.sol";
import {TickMath} from "./TickMath.sol";

library Tick {
	struct Info {
		bool initialized;
		uint128 liquidityGross;
		int128 liquidityNet;
		uint256 feeGrowthOutside0X128;
		uint256 feeGrowthOutside1X128;
	}

	/// Returns the most liquidity that a tick may hold, so that all ticks together fit in 128 bits.
	function maxLiquidity(uint24 tickSpacing) internal pure returns (uint128)
	{
		uint24 usableTicks = 2 * (uint24(TickMath.MAX_TICK) / tickSpacing) + 1;
		return type(uint128).max / usableTicks;
	}

	/// Applies a liquidity change to one end of a range and tells whether the tick came into or went out of use.
	function update(
		mapping(int24 => Info) storage self,
		int24 tick,
		int24 currentTick,
		int128 liquidityDelta,
		uint256 feeGrowthGlobal0X128,
		uint256 feeGrowthGlobal1X128,
		bool upper,
		uint128 liquidityLimit
	) internal returns (bool flipped)
	{
		Info storage info = self[tick];
		uint128 liquidityBefore = info.liquidityGross;
		uint128 liquidityAfter = LiquidityMath.addLiquidity(liquidityBefore, liquidityDelta);
		if (liquidityAfter > liquidityLimit) revert IUniswapV3Pool.TooMuchLiquidity();

		if (liquidityBefore == 0) {
			info.initialized = true;

			if (tick <= currentTick) {
				info.feeGrowthOutside0X128 = feeGrowthGlobal0X128;
				info.feeGrowthOutside1X128 = feeGrowthGlobal1X128;
			}
		}

		info.liquidityGross = liquidityAfter;
		info.liquidityNet = upper ? info.liquidityNet - liquidityDelta : info.liquidityNet + liquidityDelta;
		flipped = (liquidityBefore == 0) != (liquidityAfter == 0);
	}

	/// Moves the fee records of a tick to its other side and returns the liquidity that an upward crossing adds.
	function cross(
		mapping(int24 => Info) storage self,
		int24 tick,
		uint256 feeGrowthGlobal0X128,
		uint256 feeGrowthGlobal1X128
	) internal returns (int128 liquidityNet)
	{
		Info storage info = self[tick];

		unchecked {
			info.feeGrowthOutside0X128 = feeGrowthGlobal0X128 - info.feeGrowthOutside0X128;
			info.feeGrowthOutside1X128 = feeGrowthGlobal1X128 - info.feeGrowthOutside1X128;
		}

		liquidityNet = info.liquidityNet;
	}

	/// Returns the fee growth inside a range, of which only the change over time has a meaning.
	function getFeeGrowthInside(
		mapping(int24 => Info) storage self,
		int24 lowerTick,
		int24 upperTick,
		int24 currentTick,
		uint256 feeGrowthGlobal0X128,
		uint256 feeGrowthGlobal1X128
	) internal view returns (uint256 feeGrowthInside0X128, uint256 feeGrowthInside1X128)
	{
		Info storage lower = self[lowerTick];
		Info storage upper = self[upperTick];

		unchecked {
			if (currentTick < lowerTick) {
				feeGrowthInside0X128 = lower.feeGrowthOutside0X128 - upper.feeGrowthOutside0X128;
				feeGrowthInside1X128 = lower.feeGrowthOutside1X128 - upper.feeGrowthOutside1X128;
			} else if (currentTick < upperTick) {
				feeGrowthInside0X128 = feeGrowthGlobal0X128 - lower.feeGrowthOutside0X128 - upper.feeGrowthOutside0X128;
				feeGrowthInside1X128 = feeGrowthGlobal1X128 - lower.feeGrowthOutside1X128 - upper.feeGrowthOutside1X128;
			} else {
				feeGrowthInside0X128 = upper.feeGrowthOutside0X128 - lower.feeGrowthOutside0X128;
				feeGrowthInside1X128 = upper.feeGrowthOutside1X128 - lower.feeGrowthOutside1X128;
			}
		}
	}
}
