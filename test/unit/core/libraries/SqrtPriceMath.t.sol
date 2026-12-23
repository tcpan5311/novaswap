// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {SqrtPriceMath} from "../../../../contracts/core/libraries/SqrtPriceMath.sol";

contract SqrtPriceMathTest is Test {
	uint160 private constant PRICE_1 = 79228162514264337593543950336;
	uint160 private constant PRICE_1_21 = 87150978765690771352898345369;

	/// Computes the token amounts between two prices, rounded in the requested direction.
	function testAmountDeltas() public pure
	{
		assertEq(SqrtPriceMath.calcAmount0Delta(PRICE_1, PRICE_1_21, 1 ether, true), 90909090909090910);
		assertEq(SqrtPriceMath.calcAmount0Delta(PRICE_1, PRICE_1_21, 1 ether, false), 90909090909090909);
		assertEq(SqrtPriceMath.calcAmount1Delta(PRICE_1, PRICE_1_21, 1 ether, true), 100000000000000000);
		assertEq(SqrtPriceMath.calcAmount1Delta(PRICE_1, PRICE_1_21, 1 ether, false), 99999999999999999);
		assertEq(SqrtPriceMath.calcAmount0Delta(1, 3, 1, true), 52818775009509558395695966891);
		assertEq(SqrtPriceMath.calcAmount0Delta(1, 3, 1, false), 52818775009509558395695966890);
	}

	/// Gives the same amounts whichever of the two prices comes first.
	function testAmountDeltasIgnoreThePriceOrder() public pure
	{
		assertEq(
			SqrtPriceMath.calcAmount0Delta(PRICE_1_21, PRICE_1, 1 ether, true),
			SqrtPriceMath.calcAmount0Delta(PRICE_1, PRICE_1_21, 1 ether, true)
		);
		assertEq(
			SqrtPriceMath.calcAmount1Delta(PRICE_1_21, PRICE_1, 1 ether, true),
			SqrtPriceMath.calcAmount1Delta(PRICE_1, PRICE_1_21, 1 ether, true)
		);
	}

	/// Charges for added liquidity rounded up and refunds removed liquidity rounded down.
	function testSignedAmountDeltasFavourThePool() public pure
	{
		assertEq(SqrtPriceMath.calcAmount0Delta(PRICE_1, PRICE_1_21, int128(1 ether)), 90909090909090910);
		assertEq(SqrtPriceMath.calcAmount0Delta(PRICE_1, PRICE_1_21, -int128(1 ether)), -90909090909090909);
		assertEq(SqrtPriceMath.calcAmount1Delta(PRICE_1, PRICE_1_21, int128(1 ether)), 100000000000000000);
		assertEq(SqrtPriceMath.calcAmount1Delta(PRICE_1, PRICE_1_21, -int128(1 ether)), -99999999999999999);
	}

	/// Moves the price by an input, down for token0 and up for token1.
	function testPriceAfterInput() public pure
	{
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 1 ether, 0.1 ether, true), 72025602285694852357767227579);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 1 ether, 0.1 ether, false), PRICE_1_21);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 1 ether, 0, true), PRICE_1);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 1 ether, 0, false), PRICE_1);
	}

	/// Moves the price by an output, down for token1 and up for token0.
	function testPriceAfterOutput() public pure
	{
		assertEq(SqrtPriceMath.getNextSqrtPriceFromOutput(PRICE_1, 1 ether, 0.1 ether, false), 88031291682515930659493278152);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromOutput(PRICE_1, 1 ether, 0.1 ether, true), 71305346262837903834189555302);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromOutput(PRICE_1, 1 ether, 0, true), PRICE_1);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromOutput(PRICE_1, 1 ether, 0, false), PRICE_1);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromOutput(1, 1 ether, 0, true), 1);
	}

	/// Still finds the price when an input is so large that the first formula would overflow.
	function testPriceAfterHugeInput() public pure
	{
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 10 ether, 1 << 100, true), 624999999995069620);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 1, type(uint256).max / 2, true), 1);
		assertEq(SqrtPriceMath.getNextSqrtPriceFromInput(1, 1, 1 << 255, true), 1);
		assertEq(
			SqrtPriceMath.getNextSqrtPriceFromInput(1 << 159, 1 << 127, 1 << 98, true),
			42535295862641427854495180567240245249
		);
	}

	/// Fails when an output asks for everything the liquidity holds or more.
	function testPriceAfterOutputRejectsTooMuch() public
	{
		uint160 price = 20282409603651670423947251286016;
		assertEq(this.priceAfterOutput(price, 1024, 262143, true), 77371252455336267181195264);

		vm.expectRevert(bytes("Math: amount too large"));
		this.priceAfterOutput(price, 1024, 262144, true);

		vm.expectRevert(bytes("Math: amount too large"));
		this.priceAfterOutput(price, 1024, 4, false);

		vm.expectRevert(bytes("Math: amount too large"));
		this.priceAfterOutput(PRICE_1, 1, type(uint256).max, false);
	}

	/// Fails without a price or without liquidity.
	function testPriceAfterSwapNeedsPriceAndLiquidity() public
	{
		vm.expectRevert(bytes(""));
		this.priceAfterInput(0, 1, 1, true);

		vm.expectRevert(bytes(""));
		this.priceAfterInput(1, 0, 1, true);

		vm.expectRevert(bytes(""));
		this.priceAfterOutput(0, 1, 1, true);

		vm.expectRevert(bytes(""));
		this.priceAfterOutput(1, 0, 1, true);

		vm.expectRevert(bytes(""));
		this.amount0Between(0, PRICE_1, 1 ether);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function priceAfterInput(uint160 price, uint128 liquidity, uint256 amount, bool zeroForOne) external pure returns (uint160)
	{
		return SqrtPriceMath.getNextSqrtPriceFromInput(price, liquidity, amount, zeroForOne);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function priceAfterOutput(uint160 price, uint128 liquidity, uint256 amount, bool zeroForOne) external pure returns (uint160)
	{
		return SqrtPriceMath.getNextSqrtPriceFromOutput(price, liquidity, amount, zeroForOne);
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function amount0Between(uint160 priceA, uint160 priceB, uint128 liquidity) external pure returns (uint256)
	{
		return SqrtPriceMath.calcAmount0Delta(priceA, priceB, liquidity, true);
	}
}
