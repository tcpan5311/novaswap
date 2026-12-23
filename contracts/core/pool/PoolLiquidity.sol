// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {IUniswapV3MintCallback} from "../../interfaces/callback/IUniswapV3MintCallback.sol";
import {LiquidityMath} from "../libraries/LiquidityMath.sol";
import {Position} from "../libraries/Position.sol";
import {SqrtPriceMath} from "../libraries/SqrtPriceMath.sol";
import {Tick} from "../libraries/Tick.sol";
import {TickBitmap} from "../libraries/TickBitmap.sol";
import {TickMath} from "../libraries/TickMath.sol";
import {PoolStorage} from "./PoolStorage.sol";

abstract contract PoolLiquidity is PoolStorage {
	using Position for Position.Info;
	using SafeCast for int256;
	using SafeCast for uint256;
	using SafeERC20 for IERC20;
	using Tick for mapping(int24 => Tick.Info);
	using TickBitmap for mapping(int16 => uint256);

	struct PositionChange {
		address owner;
		int24 lowerTick;
		int24 upperTick;
		int128 liquidityDelta;
	}

	/// Adds liquidity to a range for an owner and collects the tokens from the caller through the mint callback.
	function mint(
		address owner,
		int24 lowerTick,
		int24 upperTick,
		uint128 amount,
		bytes calldata data
	) external nonReentrant returns (uint256 amount0, uint256 amount1)
	{
		if (lowerTick >= upperTick || lowerTick < TickMath.MIN_TICK || upperTick > TickMath.MAX_TICK) revert InvalidTickRange();
		if (amount == 0) revert ZeroLiquidity();
		if (slot0.sqrtPriceX96 == 0) revert NotInitialized();

		(int256 amount0Delta, int256 amount1Delta) = _changePosition(PositionChange({
			owner: owner,
			lowerTick: lowerTick,
			upperTick: upperTick,
			liquidityDelta: int256(uint256(amount)).toInt128()
		}));
		(amount0, amount1) = (uint256(amount0Delta), uint256(amount1Delta));

		_collectPayment(amount0, amount1, data);

		emit Mint(msg.sender, owner, lowerTick, upperTick, amount, amount0, amount1);
	}

	/// Removes liquidity from a position of the caller and records the freed tokens as owed.
	function burn(int24 lowerTick, int24 upperTick, uint128 amount) external nonReentrant returns (uint256 amount0, uint256 amount1)
	{
		(int256 amount0Delta, int256 amount1Delta) = _changePosition(PositionChange({
			owner: msg.sender,
			lowerTick: lowerTick,
			upperTick: upperTick,
			liquidityDelta: -int256(uint256(amount)).toInt128()
		}));
		(amount0, amount1) = (uint256(-amount0Delta), uint256(-amount1Delta));

		Position.Info storage position = positions[Position.key(msg.sender, lowerTick, upperTick)];
		position.tokensOwed0 += amount0.toUint128();
		position.tokensOwed1 += amount1.toUint128();

		emit Burn(msg.sender, lowerTick, upperTick, amount, amount0, amount1);
	}

	/// Sends tokens owed to a position of the caller, up to the requested amounts.
	function collect(
		address recipient,
		int24 lowerTick,
		int24 upperTick,
		uint128 amount0Requested,
		uint128 amount1Requested
	) external nonReentrant returns (uint128 amount0, uint128 amount1)
	{
		Position.Info storage position = positions[Position.key(msg.sender, lowerTick, upperTick)];
		amount0 = uint128(Math.min(amount0Requested, position.tokensOwed0));
		amount1 = uint128(Math.min(amount1Requested, position.tokensOwed1));

		position.tokensOwed0 -= amount0;
		position.tokensOwed1 -= amount1;
		if (amount0 > 0) IERC20(token0).safeTransfer(recipient, amount0);
		if (amount1 > 0) IERC20(token1).safeTransfer(recipient, amount1);

		emit Collect(msg.sender, recipient, lowerTick, upperTick, amount0, amount1);
	}

	/// Applies a liquidity change to the pool state and returns the tokens that it moves.
	function _changePosition(PositionChange memory change) private returns (int256 amount0, int256 amount1)
	{
		Slot0 memory current = slot0;
		(uint256 feeGrowthInside0X128, uint256 feeGrowthInside1X128) = _changeTicks(change, current.tick);

		positions[Position.key(change.owner, change.lowerTick, change.upperTick)].update(
			change.liquidityDelta,
			feeGrowthInside0X128,
			feeGrowthInside1X128
		);

		if (current.tick >= change.lowerTick && current.tick < change.upperTick) {
			liquidity = LiquidityMath.addLiquidity(liquidity, change.liquidityDelta);
		}

		return _amountsOfChange(change, current);
	}

	/// Applies a liquidity change to both ends of its range and returns the fee growth inside that range.
	function _changeTicks(
		PositionChange memory change,
		int24 currentTick
	) private returns (uint256 feeGrowthInside0X128, uint256 feeGrowthInside1X128)
	{
		uint256 feeGrowth0X128 = feeGrowthGlobal0X128;
		uint256 feeGrowth1X128 = feeGrowthGlobal1X128;

		_changeTick(change.lowerTick, currentTick, change.liquidityDelta, feeGrowth0X128, feeGrowth1X128, false);
		_changeTick(change.upperTick, currentTick, change.liquidityDelta, feeGrowth0X128, feeGrowth1X128, true);

		return ticks.getFeeGrowthInside(change.lowerTick, change.upperTick, currentTick, feeGrowth0X128, feeGrowth1X128);
	}

	/// Applies a liquidity change to one end of a range and marks in the bitmap whether the tick is still in use.
	function _changeTick(
		int24 tick,
		int24 currentTick,
		int128 liquidityDelta,
		uint256 feeGrowth0X128,
		uint256 feeGrowth1X128,
		bool upper
	) private
	{
		bool flipped = ticks.update(
			tick,
			currentTick,
			liquidityDelta,
			feeGrowth0X128,
			feeGrowth1X128,
			upper,
			maxLiquidityPerTick
		);
		if (flipped) tickBitmap.flipTick(tick, int24(tickSpacing));
	}

	/// Returns the tokens that a liquidity change moves into the pool at the current price.
	function _amountsOfChange(
		PositionChange memory change,
		Slot0 memory current
	) private pure returns (int256 amount0, int256 amount1)
	{
		uint160 sqrtPriceLowerX96 = TickMath.getSqrtRatioAtTick(change.lowerTick);
		uint160 sqrtPriceUpperX96 = TickMath.getSqrtRatioAtTick(change.upperTick);

		if (current.tick < change.lowerTick) {
			amount0 = SqrtPriceMath.calcAmount0Delta(sqrtPriceLowerX96, sqrtPriceUpperX96, change.liquidityDelta);
		} else if (current.tick < change.upperTick) {
			amount0 = SqrtPriceMath.calcAmount0Delta(current.sqrtPriceX96, sqrtPriceUpperX96, change.liquidityDelta);
			amount1 = SqrtPriceMath.calcAmount1Delta(sqrtPriceLowerX96, current.sqrtPriceX96, change.liquidityDelta);
		} else {
			amount1 = SqrtPriceMath.calcAmount1Delta(sqrtPriceLowerX96, sqrtPriceUpperX96, change.liquidityDelta);
		}
	}

	/// Asks the caller to pay for new liquidity and checks that both amounts arrived.
	function _collectPayment(uint256 amount0, uint256 amount1, bytes calldata data) private
	{
		uint256 balance0Before = amount0 > 0 ? _balanceOf(token0) : 0;
		uint256 balance1Before = amount1 > 0 ? _balanceOf(token1) : 0;

		IUniswapV3MintCallback(msg.sender).uniswapV3MintCallback(amount0, amount1, data);

		if (amount0 > 0 && balance0Before + amount0 > _balanceOf(token0)) revert InsufficientInputAmount();
		if (amount1 > 0 && balance1Before + amount1 > _balanceOf(token1)) revert InsufficientInputAmount();
	}
}
