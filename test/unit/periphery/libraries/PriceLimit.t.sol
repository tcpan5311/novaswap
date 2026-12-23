// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {TickMath} from "../../../../contracts/core/libraries/TickMath.sol";
import {PriceLimit} from "../../../../contracts/periphery/libraries/PriceLimit.sol";

contract PriceLimitTest is Test {
	/// Keeps a limit that was given, and replaces a missing one with the last price inside the supported range.
	function testLimitOrFurthestPrice() public pure
	{
		assertEq(PriceLimit.orFurthest(123, true), 123);
		assertEq(PriceLimit.orFurthest(123, false), 123);
		assertEq(PriceLimit.orFurthest(0, true), TickMath.MIN_SQRT_RATIO + 1);
		assertEq(PriceLimit.orFurthest(0, false), TickMath.MAX_SQRT_RATIO - 1);
	}
}
