// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {TickMath} from "../../core/libraries/TickMath.sol";

library PriceLimit {
	/// Returns a price limit, or the furthest price in the direction of the swap when the limit is zero.
	function orFurthest(uint160 sqrtPriceLimitX96, bool zeroForOne) internal pure returns (uint160)
	{
		if (sqrtPriceLimitX96 != 0) return sqrtPriceLimitX96;

		return zeroForOne ? TickMath.MIN_SQRT_RATIO + 1 : TickMath.MAX_SQRT_RATIO - 1;
	}
}
