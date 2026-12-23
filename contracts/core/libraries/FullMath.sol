// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {mulDiv as fullMulDiv} from "@prb/math/src/Common.sol";

library FullMath {
	/// Multiplies two numbers and divides the full product, rounding down.
	function mulDiv(uint256 a, uint256 b, uint256 denominator) internal pure returns (uint256 result)
	{
		result = fullMulDiv(a, b, denominator);
	}

	/// Multiplies two numbers and divides the full product, rounding up.
	function mulDivRoundingUp(uint256 a, uint256 b, uint256 denominator) internal pure returns (uint256 result)
	{
		result = mulDiv(a, b, denominator);
		if (mulmod(a, b, denominator) > 0) ++result;
	}

	/// Divides two numbers, rounding up.
	function divRoundingUp(uint256 numerator, uint256 denominator) internal pure returns (uint256 result)
	{
		result = numerator / denominator;
		if (numerator % denominator > 0) ++result;
	}
}
