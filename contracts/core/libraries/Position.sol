// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {FixedPoint128} from "./FixedPoint128.sol";
import {FullMath} from "./FullMath.sol";
import {LiquidityMath} from "./LiquidityMath.sol";

library Position {
	struct Info {
		uint128 liquidity;
		uint256 feeGrowthInside0LastX128;
		uint256 feeGrowthInside1LastX128;
		uint128 tokensOwed0;
		uint128 tokensOwed1;
	}

	/// Returns the key under which a pool stores the position of an owner in a range.
	function key(address owner, int24 lowerTick, int24 upperTick) internal pure returns (bytes32)
	{
		return keccak256(abi.encodePacked(owner, lowerTick, upperTick));
	}

	/// Credits the fees earned since the last update and then applies a liquidity change.
	function update(
		Info storage self,
		int128 liquidityDelta,
		uint256 feeGrowthInside0X128,
		uint256 feeGrowthInside1X128
	) internal
	{
		uint128 liquidity = self.liquidity;

		self.tokensOwed0 += _feesEarned(self.feeGrowthInside0LastX128, feeGrowthInside0X128, liquidity);
		self.tokensOwed1 += _feesEarned(self.feeGrowthInside1LastX128, feeGrowthInside1X128, liquidity);
		self.feeGrowthInside0LastX128 = feeGrowthInside0X128;
		self.feeGrowthInside1LastX128 = feeGrowthInside1X128;
		self.liquidity = LiquidityMath.addLiquidity(liquidity, liquidityDelta);
	}

	/// Returns the fees that liquidity earned between two readings of a growth counter.
	function _feesEarned(uint256 growthBeforeX128, uint256 growthAfterX128, uint128 liquidity) private pure returns (uint128)
	{
		unchecked {
			return uint128(FullMath.mulDiv(growthAfterX128 - growthBeforeX128, liquidity, FixedPoint128.Q128));
		}
	}
}
