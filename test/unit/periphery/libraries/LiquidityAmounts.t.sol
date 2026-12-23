// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {Test} from "forge-std/Test.sol";

import {SqrtPriceMath} from "../../../../contracts/core/libraries/SqrtPriceMath.sol";
import {LiquidityAmounts} from "../../../../contracts/periphery/libraries/LiquidityAmounts.sol";

contract LiquidityAmountsTest is Test {
	uint160 private constant PRICE_1 = 79228162514264337593543950336;
	uint160 private constant PRICE_LOWER = 75541088972021052632782079082;
	uint160 private constant PRICE_UPPER = 83095197869223157896060286990;

	/// Uses both amounts inside the range and only one of them at its edges and beyond.
	function testLiquidityForAmounts() public pure
	{
		assertEq(_liquidityAt(PRICE_1), 2148);
		assertEq(_liquidityAt(PRICE_LOWER - 1), 1048);
		assertEq(_liquidityAt(PRICE_LOWER), 1048);
		assertEq(_liquidityAt(PRICE_UPPER), 2097);
		assertEq(_liquidityAt(PRICE_UPPER + 1), 2097);
	}

	/// Accepts the two ends of the range in either order.
	function testLiquidityForAmountsIgnoresTheRangeOrder() public pure
	{
		assertEq(LiquidityAmounts.getLiquidityForAmounts(PRICE_1, PRICE_UPPER, PRICE_LOWER, 100, 200), 2148);
	}

	/// Lets the scarcer token decide even when the other one could fund more liquidity than a position can hold.
	function testLiquidityNextToTheRangeEdge() public pure
	{
		assertEq(
			LiquidityAmounts.getLiquidityForAmounts(PRICE_UPPER - 1, PRICE_LOWER, PRICE_UPPER, 1 ether, 1 ether),
			LiquidityAmounts.getLiquidityForAmounts(PRICE_UPPER, PRICE_LOWER, PRICE_UPPER, 1 ether, 1 ether)
		);
	}

	/// Fails instead of cutting off a result that is too large for a position.
	function testLiquidityRejectsTooLargeAmounts() public
	{
		vm.expectPartialRevert(SafeCast.SafeCastOverflowedUintDowncast.selector);
		this.liquidityForAmounts(PRICE_1, PRICE_LOWER, PRICE_UPPER, type(uint160).max, type(uint160).max);
	}

	/// Never returns liquidity that costs more than the amounts it was computed from.
	function testFuzzLiquidityIsAffordable(uint160 price, uint160 lower, uint160 upper, uint256 amount0, uint256 amount1) public pure
	{
		lower = uint160(bound(lower, PRICE_1 / 1e6, PRICE_1 * 1e6));
		upper = uint160(bound(upper, lower + lower / 1e4, PRICE_1 * 1e7));
		price = uint160(bound(price, lower + lower / 1e5, upper));
		amount0 = bound(amount0, 0, 1e27);
		amount1 = bound(amount1, 0, 1e27);

		uint128 liquidity = LiquidityAmounts.getLiquidityForAmounts(price, lower, upper, amount0, amount1);

		assertLe(SqrtPriceMath.calcAmount0Delta(price, upper, liquidity, true), amount0);
		assertLe(SqrtPriceMath.calcAmount1Delta(lower, price, liquidity, true), amount1);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function liquidityForAmounts(
		uint160 price,
		uint160 lower,
		uint160 upper,
		uint256 amount0,
		uint256 amount1
	) external pure returns (uint128)
	{
		return LiquidityAmounts.getLiquidityForAmounts(price, lower, upper, amount0, amount1);
	}

	/// Returns the liquidity that 100 of token0 and 200 of token1 fund at a price.
	function _liquidityAt(uint160 price) private pure returns (uint128)
	{
		return LiquidityAmounts.getLiquidityForAmounts(price, PRICE_LOWER, PRICE_UPPER, 100, 200);
	}
}
