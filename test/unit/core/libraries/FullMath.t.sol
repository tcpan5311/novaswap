// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {PRBMath_MulDiv_Overflow} from "@prb/math/src/Common.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Test, stdError} from "forge-std/Test.sol";

import {FullMath} from "../../../../contracts/core/libraries/FullMath.sol";

contract FullMathTest is Test {
	/// Keeps full precision when the product of the two numbers does not fit in 256 bits.
	function testMulDivKeepsFullPrecision() public pure
	{
		uint256 max = type(uint256).max;

		assertEq(FullMath.mulDiv(max, max, max), max);
		assertEq(FullMath.mulDiv(1 << 200, 1 << 100, 1 << 60), 1 << 240);
		assertEq(FullMath.mulDiv(7, 3, 2), 10);
		assertEq(FullMath.mulDivRoundingUp(7, 3, 2), 11);
		assertEq(FullMath.mulDivRoundingUp(8, 3, 2), 12);
	}

	/// Matches an independent implementation for any numbers, rounding down and up.
	function testFuzzMulDivMatchesOpenZeppelin(uint256 a, uint256 b, uint256 denominator) public pure
	{
		(uint256 high, ) = Math.mul512(a, b);
		denominator = bound(denominator, high + 1, type(uint256).max);
		uint256 expected = Math.mulDiv(a, b, denominator);

		assertEq(FullMath.mulDiv(a, b, denominator), expected);
		vm.assume(expected < type(uint256).max);
		assertEq(FullMath.mulDivRoundingUp(a, b, denominator), Math.mulDiv(a, b, denominator, Math.Rounding.Ceil));
	}

	/// Rounds a division up only when it leaves a remainder.
	function testDivRoundingUp() public pure
	{
		assertEq(FullMath.divRoundingUp(0, 5), 0);
		assertEq(FullMath.divRoundingUp(10, 5), 2);
		assertEq(FullMath.divRoundingUp(11, 5), 3);
		assertEq(FullMath.divRoundingUp(type(uint256).max, 2), 1 << 255);
	}

	/// Fails when the result does not fit in 256 bits or the divisor is zero.
	function testMulDivRejectsImpossibleResults() public
	{
		vm.expectRevert(abi.encodeWithSelector(PRBMath_MulDiv_Overflow.selector, 1 << 128, 1 << 128, 1));
		this.mulDiv(1 << 128, 1 << 128, 1);

		vm.expectRevert(stdError.divisionError);
		this.mulDiv(1, 1, 0);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function mulDiv(uint256 a, uint256 b, uint256 denominator) external pure returns (uint256)
	{
		return FullMath.mulDiv(a, b, denominator);
	}
}
