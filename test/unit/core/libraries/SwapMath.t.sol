// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {SqrtPriceMath} from "../../../../contracts/core/libraries/SqrtPriceMath.sol";
import {SwapMath} from "../../../../contracts/core/libraries/SwapMath.sol";

contract SwapMathTest is Test {
	struct Step {
		uint160 price;
		uint160 target;
		uint128 liquidity;
		int256 amount;
		uint24 fee;
	}

	uint160 private constant PRICE_1 = 79228162514264337593543950336;
	uint160 private constant PRICE_1_01 = 79623317895830914510639640423;
	uint160 private constant PRICE_10 = 250541448375047931186413801569;
	uint160 private constant PRICE_100 = 792281625142643375935439503360;

	/// Stops at the target price when the amount could move the price further, for exact inputs and outputs alike.
	function testStepStopsAtTheTarget() public pure
	{
		_assertStep(
			Step({price: PRICE_1, target: PRICE_1_01, liquidity: 2 ether, amount: 1 ether, fee: 600}),
			[uint256(PRICE_1_01), 9975124224178055, 9925619580021728, 5988667735148]
		);
		_assertStep(
			Step({price: PRICE_1, target: PRICE_1_01, liquidity: 2 ether, amount: -1 ether, fee: 600}),
			[uint256(PRICE_1_01), 9975124224178055, 9925619580021728, 5988667735148]
		);
	}

	/// Ends exactly at the target price when the amount is just enough to get there.
	function testStepWithJustEnoughForTheTarget() public pure
	{
		_assertStep(
			Step({price: PRICE_1, target: PRICE_1_01, liquidity: 2 ether, amount: 9981112891913203, fee: 600}),
			[uint256(PRICE_1_01), 9975124224178055, 9925619580021728, 5988667735148]
		);
		_assertStep(
			Step({price: PRICE_1, target: PRICE_1_01, liquidity: 2 ether, amount: -9925619580021728, fee: 600}),
			[uint256(PRICE_1_01), 9975124224178055, 9925619580021728, 5988667735148]
		);
	}

	/// Spends an exact input completely when it does not reach the target.
	function testStepSpendsTheWholeInput() public pure
	{
		uint160 reached = SqrtPriceMath.getNextSqrtPriceFromInput(PRICE_1, 2 ether, 0.9994 ether, false);

		_assertStep(
			Step({price: PRICE_1, target: PRICE_10, liquidity: 2 ether, amount: 1 ether, fee: 600}),
			[uint256(reached), 0.9994 ether, 666399946655997866, 0.0006 ether]
		);
	}

	/// Delivers an exact output completely when it does not reach the target.
	function testStepDeliversTheWholeOutput() public pure
	{
		uint160 reached = SqrtPriceMath.getNextSqrtPriceFromOutput(PRICE_1, 2 ether, 1 ether, false);

		_assertStep(
			Step({price: PRICE_1, target: PRICE_100, liquidity: 2 ether, amount: -1 ether, fee: 600}),
			[uint256(reached), 2 ether, 1 ether, 1200720432259356]
		);
	}

	/// Never delivers more than the requested output, even when the smallest price change releases more.
	function testStepCapsTheOutput() public pure
	{
		_assertStep(
			Step({
				price: 417332158212080721273783715441582,
				target: 1452870262520218020823638996,
				liquidity: 159344665391607089467575320103,
				amount: -1,
				fee: 1
			}),
			[uint256(417332158212080721273783715441581), 1, 1, 1]
		);
	}

	/// Keeps an input that is too small to move the price as the fee.
	function testStepTakesATinyInputAsFee() public pure
	{
		_assertStep(
			Step({price: 2413, target: 79887613182836312, liquidity: 1985041575832132834610021537970, amount: 10, fee: 1872}),
			[uint256(2413), 0, 0, 10]
		);
	}

	/// Uses part of an input when the target is the lowest possible price.
	function testStepTowardsTheLowestPrice() public pure
	{
		_assertStep(
			Step({price: 2, target: 1, liquidity: 1, amount: 3915081100057732413702495386755767, fee: 1}),
			[uint256(1), 39614081257132168796771975168, 0, 39614120871253040049813]
		);
	}

	/// Reaches the target without delivering the whole output when the liquidity runs out on the way.
	function testStepWithTooLittleLiquidityForTheOutput() public pure
	{
		uint160 price = 20282409603651670423947251286016;

		_assertStep(
			Step({price: price, target: price * 11 / 10, liquidity: 1024, amount: -4, fee: 3000}),
			[uint256(price) * 11 / 10, 26215, 0, 79]
		);
		_assertStep(
			Step({price: price, target: price * 9 / 10, liquidity: 1024, amount: -263000, fee: 3000}),
			[uint256(price) * 9 / 10, 1, 26214, 1]
		);
	}

	/// Holds the rules of a step for any prices, liquidity, amount and fee.
	function testFuzzStepRules(uint160 price, uint160 target, uint128 liquidity, int256 amount, uint24 fee) public pure
	{
		price = uint160(bound(price, 1, type(uint160).max));
		target = uint160(bound(target, 1, type(uint160).max));
		liquidity = uint128(bound(liquidity, 1, type(uint128).max));
		amount = bound(amount, type(int256).min + 1, type(int256).max);
		fee = uint24(bound(fee, 1, 999_999));

		(uint160 next, uint256 amountIn, uint256 amountOut, uint256 feeAmount) =
			SwapMath.computeSwapStep(price, target, liquidity, amount, fee);

		if (amount < 0) assertLe(amountOut, uint256(-amount));
		else assertLe(amountIn + feeAmount, uint256(amount));

		if (next != target && amount < 0) assertEq(amountOut, uint256(-amount));
		if (next != target && amount >= 0) assertEq(amountIn + feeAmount, uint256(amount));

		if (target <= price) assertTrue(next <= price && next >= target);
		else assertTrue(next >= price && next <= target);
	}

	/// Computes a step and checks the price, the input, the output and the fee.
	function _assertStep(Step memory step, uint256[4] memory expected) private pure
	{
		(uint160 price, uint256 amountIn, uint256 amountOut, uint256 feeAmount) =
			SwapMath.computeSwapStep(step.price, step.target, step.liquidity, step.amount, step.fee);

		assertEq(price, expected[0]);
		assertEq(amountIn, expected[1]);
		assertEq(amountOut, expected[2]);
		assertEq(feeAmount, expected[3]);
	}
}
