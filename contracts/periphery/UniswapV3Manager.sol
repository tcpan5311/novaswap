// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {Position} from "../core/libraries/Position.sol";
import {IUniswapV3Manager} from "../interfaces/IUniswapV3Manager.sol";
import {LiquidityManagement} from "./base/LiquidityManagement.sol";
import {Multicall} from "./base/Multicall.sol";
import {PoolResolver} from "./base/PoolResolver.sol";
import {SelfPermit} from "./base/SelfPermit.sol";
import {Path} from "./libraries/Path.sol";
import {PriceLimit} from "./libraries/PriceLimit.sol";

contract UniswapV3Manager is IUniswapV3Manager, LiquidityManagement, Multicall, SelfPermit {
	using Path for bytes;
	using SafeCast for uint256;

	uint256 private constant NO_AMOUNT_CACHED = type(uint256).max;

	uint256 private amountInCached = NO_AMOUNT_CACHED;

	/// Connects the manager to the factory whose pools it uses.
	constructor(address factory_) PoolResolver(factory_)
	{}

	/// Returns the liquidity, fee checkpoints and owed tokens of a position in a pool.
	function getPosition(GetPositionParams calldata params) external view returns (
		uint128 liquidity,
		uint256 feeGrowthInside0LastX128,
		uint256 feeGrowthInside1LastX128,
		uint128 tokensOwed0,
		uint128 tokensOwed1
	)
	{
		return _getPool(params.tokenA, params.tokenB, params.fee).positions(
			Position.key(params.owner, params.lowerTick, params.upperTick)
		);
	}

	/// Adds liquidity to a pool as a position that the caller owns directly.
	function mint(MintParams calldata params) external returns (uint256 amount0, uint256 amount1)
	{
		(, amount0, amount1) = _addLiquidity(LiquidityRequest({
			pool: _getPool(params.tokenA, params.tokenB, params.fee),
			owner: msg.sender,
			lowerTick: params.lowerTick,
			upperTick: params.upperTick,
			amount0Desired: params.amount0Desired,
			amount1Desired: params.amount1Desired,
			amount0Min: params.amount0Min,
			amount1Min: params.amount1Min
		}));
	}

	/// Sells an exact amount through one pool and sends the output to the caller.
	function swapExactInputSingle(SwapExactInputSingleParams calldata params) external returns (uint256 amountOut)
	{
		bytes memory path = abi.encodePacked(params.tokenIn, params.fee, params.tokenOut);
		amountOut = _sell(params.amountIn, msg.sender, params.sqrtPriceLimitX96, SwapCallbackData({path: path, payer: msg.sender}));
	}

	/// Buys an exact amount through one pool for the caller without spending more than the maximum.
	function swapExactOutputSingle(SwapExactOutputSingleParams calldata params) external returns (uint256 amountIn)
	{
		bytes memory path = abi.encodePacked(params.tokenIn, params.fee, params.tokenOut);
		amountIn = _buyAlongPath(path, params.amountOut, msg.sender, params.sqrtPriceLimitX96, params.amountInMaximum);
	}

	/// Sells an exact amount along a path of pools and requires a minimum output.
	function swapExactInput(SwapExactInputParams calldata params) external returns (uint256 amountOut)
	{
		bytes memory path = params.path;
		address payer = msg.sender;
		amountOut = params.amountIn;

		while (path.hasMultiplePools()) {
			amountOut = _sell(amountOut, address(this), 0, SwapCallbackData({path: path.getFirstPool(), payer: payer}));
			path = path.skipToken();
			payer = address(this);
		}

		amountOut = _sell(amountOut, params.recipient, 0, SwapCallbackData({path: path.getFirstPool(), payer: payer}));
		if (amountOut < params.minAmountOut) revert TooLittleReceived(amountOut);
	}

	/// Buys an exact amount along a path of pools without spending more than the maximum.
	function swapExactOutput(SwapExactOutputParams calldata params) external returns (uint256 amountIn)
	{
		amountIn = _buyAlongPath(params.path, params.amountOut, params.recipient, 0, params.maxAmountIn);
	}

	/// Pays the calling pool, first buying the tokens for it when the path leads through more pools.
	function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external
	{
		if (amount0Delta <= 0 && amount1Delta <= 0) revert("No payment required");

		SwapCallbackData memory swapData = abi.decode(data, (SwapCallbackData));
		(address tokenIn, address tokenOut, uint24 fee) = swapData.path.decodeLastPool();
		_requirePoolCaller(tokenIn, tokenOut, fee);

		uint256 amountToPay = uint256(amount0Delta > 0 ? amount0Delta : amount1Delta);

		if (swapData.path.hasMultiplePools()) {
			_buy(amountToPay, address(this), 0, SwapCallbackData({path: swapData.path.skipLastToken(), payer: swapData.payer}));
			swapData.payer = address(this);
		}

		_pay(tokenIn, swapData.payer, amountToPay);
	}

	/// Sells an exact amount through the pool of a path that holds only one.
	function _sell(
		uint256 amountIn,
		address recipient,
		uint160 sqrtPriceLimitX96,
		SwapCallbackData memory swapData
	) private returns (uint256 amountOut)
	{
		(, amountOut) = _swapInLastPool(amountIn.toInt256(), recipient, sqrtPriceLimitX96, swapData);
	}

	/// Buys from the last pool of a path and records the cost once that is also the first pool.
	function _buy(
		uint256 amountOut,
		address recipient,
		uint160 sqrtPriceLimitX96,
		SwapCallbackData memory swapData
	) private
	{
		(uint256 amountIn, uint256 amountReceived) =
			_swapInLastPool(-amountOut.toInt256(), recipient, sqrtPriceLimitX96, swapData);

		if (amountReceived < amountOut && sqrtPriceLimitX96 == 0) revert TooLittleReceived(amountReceived);
		if (!swapData.path.hasMultiplePools()) amountInCached = amountIn;
	}

	/// Buys an exact amount along a path for the caller and checks what it cost in the first token.
	function _buyAlongPath(
		bytes memory path,
		uint256 amountOut,
		address recipient,
		uint160 sqrtPriceLimitX96,
		uint256 maxAmountIn
	) private returns (uint256 amountIn)
	{
		_buy(amountOut, recipient, sqrtPriceLimitX96, SwapCallbackData({path: path, payer: msg.sender}));

		amountIn = amountInCached;
		amountInCached = NO_AMOUNT_CACHED;
		if (amountIn > maxAmountIn) revert TooMuchRequested(amountIn, maxAmountIn);
	}

	/// Runs a swap in the last pool of a path and returns what went into and came out of that pool.
	function _swapInLastPool(
		int256 amountSpecified,
		address recipient,
		uint160 sqrtPriceLimitX96,
		SwapCallbackData memory swapData
	) private returns (uint256 amountIn, uint256 amountOut)
	{
		(address tokenIn, address tokenOut, uint24 fee) = swapData.path.decodeLastPool();
		bool zeroForOne = tokenIn < tokenOut;

		(int256 amount0, int256 amount1) = _getPool(tokenIn, tokenOut, fee).swap(
			recipient,
			zeroForOne,
			amountSpecified,
			PriceLimit.orFurthest(sqrtPriceLimitX96, zeroForOne),
			abi.encode(swapData)
		);

		return zeroForOne ? (uint256(amount0), uint256(-amount1)) : (uint256(amount1), uint256(-amount0));
	}
}
