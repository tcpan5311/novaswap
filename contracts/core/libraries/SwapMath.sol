// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {FullMath} from "./FullMath.sol";
import {SqrtPriceMath} from "./SqrtPriceMath.sol";

library SwapMath {
	uint256 internal constant FEE_DENOMINATOR = 1e6;

	/// Computes how far one step moves the price towards its target, what it swaps and which fee it pays.
	function computeSwapStep(
		uint160 sqrtPriceCurrentX96,
		uint160 sqrtPriceTargetX96,
		uint128 liquidity,
		int256 amountRemaining,
		uint24 fee
	) internal pure returns (uint160 sqrtPriceNextX96, uint256 amountIn, uint256 amountOut, uint256 feeAmount)
	{
		bool exactInput = amountRemaining >= 0;
		uint256 amount = uint256(exactInput ? amountRemaining : -amountRemaining);

		sqrtPriceNextX96 = exactInput
			? _priceAfterInput(sqrtPriceCurrentX96, sqrtPriceTargetX96, liquidity, amount, fee)
			: _priceAfterOutput(sqrtPriceCurrentX96, sqrtPriceTargetX96, liquidity, amount);

		amountIn = _inputBetween(sqrtPriceCurrentX96, sqrtPriceNextX96, liquidity);
		amountOut = _outputBetween(sqrtPriceCurrentX96, sqrtPriceNextX96, liquidity);
		if (!exactInput && amountOut > amount) amountOut = amount;

		feeAmount = exactInput && sqrtPriceNextX96 != sqrtPriceTargetX96
			? amount - amountIn
			: FullMath.mulDivRoundingUp(amountIn, fee, FEE_DENOMINATOR - fee);
	}

	/// Returns the price that an exact input reaches after the fee, without passing the target.
	function _priceAfterInput(
		uint160 sqrtPriceCurrentX96,
		uint160 sqrtPriceTargetX96,
		uint128 liquidity,
		uint256 amount,
		uint24 fee
	) private pure returns (uint160)
	{
		uint256 amountLessFee = FullMath.mulDiv(amount, FEE_DENOMINATOR - fee, FEE_DENOMINATOR);

		return amountLessFee >= _inputBetween(sqrtPriceCurrentX96, sqrtPriceTargetX96, liquidity)
			? sqrtPriceTargetX96
			: SqrtPriceMath.getNextSqrtPriceFromInput(
				sqrtPriceCurrentX96,
				liquidity,
				amountLessFee,
				sqrtPriceCurrentX96 >= sqrtPriceTargetX96
			);
	}

	/// Returns the price that an exact output reaches, without passing the target.
	function _priceAfterOutput(
		uint160 sqrtPriceCurrentX96,
		uint160 sqrtPriceTargetX96,
		uint128 liquidity,
		uint256 amount
	) private pure returns (uint160)
	{
		return amount >= _outputBetween(sqrtPriceCurrentX96, sqrtPriceTargetX96, liquidity)
			? sqrtPriceTargetX96
			: SqrtPriceMath.getNextSqrtPriceFromOutput(
				sqrtPriceCurrentX96,
				liquidity,
				amount,
				sqrtPriceCurrentX96 >= sqrtPriceTargetX96
			);
	}

	/// Returns the input needed to move the price from one value to another, rounded up.
	function _inputBetween(uint160 sqrtPriceFromX96, uint160 sqrtPriceToX96, uint128 liquidity) private pure returns (uint256)
	{
		return sqrtPriceFromX96 >= sqrtPriceToX96
			? SqrtPriceMath.calcAmount0Delta(sqrtPriceToX96, sqrtPriceFromX96, liquidity, true)
			: SqrtPriceMath.calcAmount1Delta(sqrtPriceFromX96, sqrtPriceToX96, liquidity, true);
	}

	/// Returns the output released by moving the price from one value to another, rounded down.
	function _outputBetween(uint160 sqrtPriceFromX96, uint160 sqrtPriceToX96, uint128 liquidity) private pure returns (uint256)
	{
		return sqrtPriceFromX96 >= sqrtPriceToX96
			? SqrtPriceMath.calcAmount1Delta(sqrtPriceToX96, sqrtPriceFromX96, liquidity, false)
			: SqrtPriceMath.calcAmount0Delta(sqrtPriceFromX96, sqrtPriceToX96, liquidity, false);
	}
}
