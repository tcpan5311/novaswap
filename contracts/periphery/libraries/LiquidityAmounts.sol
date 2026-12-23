// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {FixedPoint96} from "../../core/libraries/FixedPoint96.sol";
import {FullMath} from "../../core/libraries/FullMath.sol";

library LiquidityAmounts {
	using SafeCast for uint256;

	/// Returns the most liquidity that two token amounts can fund in a range at the current price.
	function getLiquidityForAmounts(
		uint160 sqrtPriceX96,
		uint160 sqrtPriceAX96,
		uint160 sqrtPriceBX96,
		uint256 amount0,
		uint256 amount1
	) internal pure returns (uint128)
	{
		if (sqrtPriceAX96 > sqrtPriceBX96) (sqrtPriceAX96, sqrtPriceBX96) = (sqrtPriceBX96, sqrtPriceAX96);

		if (sqrtPriceX96 <= sqrtPriceAX96) return _liquidityForAmount0(sqrtPriceAX96, sqrtPriceBX96, amount0).toUint128();
		if (sqrtPriceX96 >= sqrtPriceBX96) return _liquidityForAmount1(sqrtPriceAX96, sqrtPriceBX96, amount1).toUint128();

		return Math.min(
			_liquidityForAmount0(sqrtPriceX96, sqrtPriceBX96, amount0),
			_liquidityForAmount1(sqrtPriceAX96, sqrtPriceX96, amount1)
		).toUint128();
	}

	/// Returns the liquidity that an amount of token0 funds between a lower and an upper price.
	function _liquidityForAmount0(uint160 sqrtPriceAX96, uint160 sqrtPriceBX96, uint256 amount0) private pure returns (uint256)
	{
		uint256 intermediate = FullMath.mulDiv(sqrtPriceAX96, sqrtPriceBX96, FixedPoint96.Q96);
		return FullMath.mulDiv(amount0, intermediate, sqrtPriceBX96 - sqrtPriceAX96);
	}

	/// Returns the liquidity that an amount of token1 funds between a lower and an upper price.
	function _liquidityForAmount1(uint160 sqrtPriceAX96, uint160 sqrtPriceBX96, uint256 amount1) private pure returns (uint256)
	{
		return FullMath.mulDiv(amount1, FixedPoint96.Q96, sqrtPriceBX96 - sqrtPriceAX96);
	}
}
