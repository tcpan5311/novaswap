// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

import {IUniswapV3SwapCallback} from "../../interfaces/callback/IUniswapV3SwapCallback.sol";
import {FixedPoint128} from "../libraries/FixedPoint128.sol";
import {FullMath} from "../libraries/FullMath.sol";
import {LiquidityMath} from "../libraries/LiquidityMath.sol";
import {Oracle} from "../libraries/Oracle.sol";
import {SwapMath} from "../libraries/SwapMath.sol";
import {Tick} from "../libraries/Tick.sol";
import {TickBitmap} from "../libraries/TickBitmap.sol";
import {TickMath} from "../libraries/TickMath.sol";
import {PoolStorage} from "./PoolStorage.sol";

abstract contract PoolSwap is PoolStorage {
	using Oracle for Oracle.Observation[65535];
	using SafeERC20 for IERC20;
	using Tick for mapping(int24 => Tick.Info);
	using TickBitmap for mapping(int16 => uint256);

	struct SwapState {
		int256 amountRemaining;
		int256 amountCalculated;
		uint160 sqrtPriceX96;
		int24 tick;
		uint128 liquidity;
		uint256 feeGrowthGlobalX128;
	}

	struct SwapStep {
		int24 nextTick;
		bool initialized;
		uint160 sqrtPriceStartX96;
		uint160 sqrtPriceNextX96;
		uint256 amountIn;
		uint256 amountOut;
		uint256 feeAmount;
	}

	/// Swaps one token for the other and collects the input from the caller through the swap callback.
	function swap(
		address recipient,
		bool zeroForOne,
		int256 amountSpecified,
		uint160 sqrtPriceLimitX96,
		bytes calldata data
	) external nonReentrant returns (int256 amount0, int256 amount1)
	{
		SwapState memory state = _startSwap(zeroForOne, amountSpecified, sqrtPriceLimitX96);

		while (state.amountRemaining != 0 && state.sqrtPriceX96 != sqrtPriceLimitX96) {
			_takeStep(state, zeroForOne, amountSpecified > 0, sqrtPriceLimitX96);
		}

		_storeSwap(state, zeroForOne);

		(amount0, amount1) = zeroForOne == (amountSpecified > 0)
			? (amountSpecified - state.amountRemaining, state.amountCalculated)
			: (state.amountCalculated, amountSpecified - state.amountRemaining);

		_exchangeTokens(recipient, zeroForOne, amount0, amount1, data);

		emit Swap(msg.sender, recipient, amount0, amount1, state.sqrtPriceX96, state.liquidity, state.tick);
	}

	/// Checks the price limit and loads everything that a swap changes into memory.
	function _startSwap(
		bool zeroForOne,
		int256 amountSpecified,
		uint160 sqrtPriceLimitX96
	) private view returns (SwapState memory state)
	{
		state = SwapState({
			amountRemaining: amountSpecified,
			amountCalculated: 0,
			sqrtPriceX96: slot0.sqrtPriceX96,
			tick: slot0.tick,
			liquidity: liquidity,
			feeGrowthGlobalX128: zeroForOne ? feeGrowthGlobal0X128 : feeGrowthGlobal1X128
		});

		bool validLimit = zeroForOne
			? sqrtPriceLimitX96 <= state.sqrtPriceX96 && sqrtPriceLimitX96 >= TickMath.MIN_SQRT_RATIO
			: sqrtPriceLimitX96 >= state.sqrtPriceX96 && sqrtPriceLimitX96 <= TickMath.MAX_SQRT_RATIO;
		if (!validLimit) revert InvalidPriceLimit();
	}

	/// Swaps at constant liquidity until the amount runs out or the price reaches the next tick or the limit.
	function _takeStep(SwapState memory state, bool zeroForOne, bool exactInput, uint160 sqrtPriceLimitX96) private
	{
		SwapStep memory step;
		step.sqrtPriceStartX96 = state.sqrtPriceX96;
		(step.nextTick, step.initialized) = tickBitmap.nextInitializedTickWithinOneWord(state.tick, int24(tickSpacing), zeroForOne);
		step.sqrtPriceNextX96 = TickMath.getSqrtRatioAtTick(step.nextTick);

		if (state.liquidity == 0) revert NotEnoughLiquidity();

		(state.sqrtPriceX96, step.amountIn, step.amountOut, step.feeAmount) = SwapMath.computeSwapStep(
			state.sqrtPriceX96,
			_nearerPrice(step.sqrtPriceNextX96, sqrtPriceLimitX96, zeroForOne),
			state.liquidity,
			state.amountRemaining,
			fee
		);

		_countAmounts(state, step, exactInput);
		_moveTick(state, step, zeroForOne);
	}

	/// Returns whichever of two prices a swap in the given direction reaches first.
	function _nearerPrice(uint160 sqrtPriceAX96, uint160 sqrtPriceBX96, bool zeroForOne) private pure returns (uint160)
	{
		return uint160(zeroForOne ? Math.max(sqrtPriceAX96, sqrtPriceBX96) : Math.min(sqrtPriceAX96, sqrtPriceBX96));
	}

	/// Adds the amounts of a step to the totals of the swap and shares its fee among the active liquidity.
	function _countAmounts(SwapState memory state, SwapStep memory step, bool exactInput) private pure
	{
		int256 paid = int256(step.amountIn + step.feeAmount);
		int256 received = int256(step.amountOut);

		if (exactInput) {
			state.amountRemaining -= paid;
			state.amountCalculated -= received;
		} else {
			state.amountRemaining += received;
			state.amountCalculated += paid;
		}

		unchecked {
			state.feeGrowthGlobalX128 += FullMath.mulDiv(step.feeAmount, FixedPoint128.Q128, state.liquidity);
		}
	}

	/// Updates the current tick after a step, crossing the next tick when the price has reached it.
	function _moveTick(SwapState memory state, SwapStep memory step, bool zeroForOne) private
	{
		if (state.sqrtPriceX96 == step.sqrtPriceNextX96) {
			if (step.initialized) _crossTick(state, step.nextTick, zeroForOne);
			state.tick = zeroForOne ? step.nextTick - 1 : step.nextTick;
		} else if (state.sqrtPriceX96 != step.sqrtPriceStartX96) {
			state.tick = TickMath.getTickAtSqrtRatio(state.sqrtPriceX96);
		}
	}

	/// Crosses a tick in use and adds or removes the liquidity of the ranges that start or end there.
	function _crossTick(SwapState memory state, int24 tick, bool zeroForOne) private
	{
		int128 liquidityNet = ticks.cross(
			tick,
			zeroForOne ? state.feeGrowthGlobalX128 : feeGrowthGlobal0X128,
			zeroForOne ? feeGrowthGlobal1X128 : state.feeGrowthGlobalX128
		);

		state.liquidity = LiquidityMath.addLiquidity(state.liquidity, zeroForOne ? -liquidityNet : liquidityNet);
		if (state.liquidity == 0) revert NotEnoughLiquidity();
	}

	/// Stores the result of a swap, with a price observation when the tick has changed.
	function _storeSwap(SwapState memory state, bool zeroForOne) private
	{
		Slot0 memory current = slot0;

		if (state.tick != current.tick) {
			(current.observationIndex, current.observationCardinality) = observations.write(
				current.observationIndex,
				_blockTimestamp(),
				current.tick,
				current.observationCardinality,
				current.observationCardinalityNext
			);
		}

		current.sqrtPriceX96 = state.sqrtPriceX96;
		current.tick = state.tick;
		slot0 = current;
		liquidity = state.liquidity;

		if (zeroForOne) feeGrowthGlobal0X128 = state.feeGrowthGlobalX128;
		else feeGrowthGlobal1X128 = state.feeGrowthGlobalX128;
	}

	/// Sends the output to the recipient, asks the caller for the input and checks that it arrived.
	function _exchangeTokens(
		address recipient,
		bool zeroForOne,
		int256 amount0,
		int256 amount1,
		bytes calldata data
	) private
	{
		(address tokenIn, address tokenOut) = zeroForOne ? (token0, token1) : (token1, token0);
		(int256 amountIn, int256 amountOut) = zeroForOne ? (amount0, amount1) : (amount1, amount0);

		IERC20(tokenOut).safeTransfer(recipient, uint256(-amountOut));

		uint256 balanceBefore = _balanceOf(tokenIn);
		IUniswapV3SwapCallback(msg.sender).uniswapV3SwapCallback(amount0, amount1, data);
		if (balanceBefore + uint256(amountIn) > _balanceOf(tokenIn)) revert InsufficientInputAmount();
	}
}
