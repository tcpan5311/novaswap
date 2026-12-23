// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

import {FixedPoint96} from "./FixedPoint96.sol";
import {FullMath} from "./FullMath.sol";

library SqrtPriceMath {
	/// Returns the amount of token0 that an amount of liquidity holds between two prices.
	function calcAmount0Delta(
		uint160 sqrtPriceAX96,
		uint160 sqrtPriceBX96,
		uint128 liquidity,
		bool roundUp
	) internal pure returns (uint256 amount0)
	{
		if (sqrtPriceAX96 > sqrtPriceBX96) (sqrtPriceAX96, sqrtPriceBX96) = (sqrtPriceBX96, sqrtPriceAX96);
		require(sqrtPriceAX96 > 0);

		uint256 numerator = uint256(liquidity) << FixedPoint96.RESOLUTION;
		uint256 difference = sqrtPriceBX96 - sqrtPriceAX96;

		amount0 = roundUp
			? FullMath.divRoundingUp(FullMath.mulDivRoundingUp(numerator, difference, sqrtPriceBX96), sqrtPriceAX96)
			: FullMath.mulDiv(numerator, difference, sqrtPriceBX96) / sqrtPriceAX96;
	}

	/// Returns the amount of token1 that an amount of liquidity holds between two prices.
	function calcAmount1Delta(
		uint160 sqrtPriceAX96,
		uint160 sqrtPriceBX96,
		uint128 liquidity,
		bool roundUp
	) internal pure returns (uint256 amount1)
	{
		uint256 difference = sqrtPriceAX96 > sqrtPriceBX96 ? sqrtPriceAX96 - sqrtPriceBX96 : sqrtPriceBX96 - sqrtPriceAX96;

		amount1 = roundUp
			? FullMath.mulDivRoundingUp(liquidity, difference, FixedPoint96.Q96)
			: FullMath.mulDiv(liquidity, difference, FixedPoint96.Q96);
	}

	/// Returns the token0 that a liquidity change moves into the pool, rounded in its favour.
	function calcAmount0Delta(
		uint160 sqrtPriceAX96,
		uint160 sqrtPriceBX96,
		int128 liquidityDelta
	) internal pure returns (int256 amount0)
	{
		amount0 = liquidityDelta < 0
			? -int256(calcAmount0Delta(sqrtPriceAX96, sqrtPriceBX96, uint128(-liquidityDelta), false))
			: int256(calcAmount0Delta(sqrtPriceAX96, sqrtPriceBX96, uint128(liquidityDelta), true));
	}

	/// Returns the token1 that a liquidity change moves into the pool, rounded in its favour.
	function calcAmount1Delta(
		uint160 sqrtPriceAX96,
		uint160 sqrtPriceBX96,
		int128 liquidityDelta
	) internal pure returns (int256 amount1)
	{
		amount1 = liquidityDelta < 0
			? -int256(calcAmount1Delta(sqrtPriceAX96, sqrtPriceBX96, uint128(-liquidityDelta), false))
			: int256(calcAmount1Delta(sqrtPriceAX96, sqrtPriceBX96, uint128(liquidityDelta), true));
	}

	/// Returns the price after an amount of the input token has been added to the pool.
	function getNextSqrtPriceFromInput(
		uint160 sqrtPriceX96,
		uint128 liquidity,
		uint256 amountIn,
		bool zeroForOne
	) internal pure returns (uint160)
	{
		require(sqrtPriceX96 > 0 && liquidity > 0);

		return zeroForOne
			? _priceAfterAddingToken0(sqrtPriceX96, liquidity, amountIn)
			: _priceAfterAddingToken1(sqrtPriceX96, liquidity, amountIn);
	}

	/// Returns the price after an amount of the output token has been removed from the pool.
	function getNextSqrtPriceFromOutput(
		uint160 sqrtPriceX96,
		uint128 liquidity,
		uint256 amountOut,
		bool zeroForOne
	) internal pure returns (uint160)
	{
		require(sqrtPriceX96 > 0 && liquidity > 0);

		return zeroForOne
			? _priceAfterRemovingToken1(sqrtPriceX96, liquidity, amountOut)
			: _priceAfterRemovingToken0(sqrtPriceX96, liquidity, amountOut);
	}

	/// Returns the lower price that follows from adding token0, rounded up.
	function _priceAfterAddingToken0(uint160 sqrtPriceX96, uint128 liquidity, uint256 amount) private pure returns (uint160)
	{
		uint256 numerator = uint256(liquidity) << FixedPoint96.RESOLUTION;
		(bool productFits, uint256 product) = Math.tryMul(amount, sqrtPriceX96);
		(bool sumFits, uint256 denominator) = Math.tryAdd(numerator, product);

		return productFits && sumFits
			? uint160(FullMath.mulDivRoundingUp(numerator, sqrtPriceX96, denominator))
			: uint160(FullMath.divRoundingUp(numerator, numerator / sqrtPriceX96 + amount));
	}

	/// Returns the higher price that follows from removing token0, rounded up.
	function _priceAfterRemovingToken0(uint160 sqrtPriceX96, uint128 liquidity, uint256 amount) private pure returns (uint160)
	{
		uint256 numerator = uint256(liquidity) << FixedPoint96.RESOLUTION;
		(bool productFits, uint256 product) = Math.tryMul(amount, sqrtPriceX96);
		require(productFits && numerator > product, "Math: amount too large");

		return uint160(FullMath.mulDivRoundingUp(numerator, sqrtPriceX96, numerator - product));
	}

	/// Returns the higher price that follows from adding token1, rounded down.
	function _priceAfterAddingToken1(uint160 sqrtPriceX96, uint128 liquidity, uint256 amount) private pure returns (uint160)
	{
		return uint160(sqrtPriceX96 + FullMath.mulDiv(amount, FixedPoint96.Q96, liquidity));
	}

	/// Returns the lower price that follows from removing token1, rounded down.
	function _priceAfterRemovingToken1(uint160 sqrtPriceX96, uint128 liquidity, uint256 amount) private pure returns (uint160)
	{
		uint256 difference = FullMath.mulDivRoundingUp(amount, FixedPoint96.Q96, liquidity);
		require(sqrtPriceX96 > difference, "Math: amount too large");

		return uint160(sqrtPriceX96 - difference);
	}
}
