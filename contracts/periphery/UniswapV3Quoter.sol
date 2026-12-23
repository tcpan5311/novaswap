// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {IUniswapV3Pool} from "../interfaces/IUniswapV3Pool.sol";
import {IUniswapV3Quoter} from "../interfaces/IUniswapV3Quoter.sol";
import {PoolResolver} from "./base/PoolResolver.sol";
import {Path} from "./libraries/Path.sol";
import {PriceLimit} from "./libraries/PriceLimit.sol";

contract UniswapV3Quoter is IUniswapV3Quoter, PoolResolver {
	using Path for bytes;
	using SafeCast for uint256;

	/// Connects the quoter to the factory whose pools it uses.
	constructor(address factory_) PoolResolver(factory_)
	{}

	/// Returns the output of selling an exact amount along a path, with the result of every pool in path order.
	function quoteExactInput(bytes memory path, uint256 amountIn) external returns (
		uint256 amountOut,
		uint160[] memory sqrtPriceX96AfterList,
		int24[] memory tickAfterList,
		uint256[] memory amountOutList
	)
	{
		uint256 poolCount = path.numPools();
		sqrtPriceX96AfterList = new uint160[](poolCount);
		tickAfterList = new int24[](poolCount);
		amountOutList = new uint256[](poolCount);
		amountOut = amountIn;

		uint256 i = 0;
		do {
			(address tokenIn, address tokenOut, uint24 fee) = path.decodeFirstPool();
			(amountOut, sqrtPriceX96AfterList[i], tickAfterList[i]) = _quoteSale(tokenIn, tokenOut, fee, amountOut, 0);
			amountOutList[i] = amountOut;
			if (path.hasMultiplePools()) path = path.skipToken();
		} while (++i < poolCount);
	}

	/// Returns the cost of buying an exact amount along a path, with the result of every pool in path order.
	function quoteExactOutput(bytes memory path, uint256 amountOut) external returns (
		uint256 amountIn,
		uint160[] memory sqrtPriceX96AfterList,
		int24[] memory tickAfterList,
		uint256[] memory amountInList
	)
	{
		uint256 i = path.numPools();
		sqrtPriceX96AfterList = new uint160[](i);
		tickAfterList = new int24[](i);
		amountInList = new uint256[](i);
		amountIn = amountOut;

		do {
			--i;
			(address tokenIn, address tokenOut, uint24 fee) = path.decodeLastPool();
			(amountIn, sqrtPriceX96AfterList[i], tickAfterList[i]) = _quotePurchase(tokenIn, tokenOut, fee, amountIn, 0);
			amountInList[i] = amountIn;
			if (path.hasMultiplePools()) path = path.skipLastToken();
		} while (i > 0);
	}

	/// Runs several quotes in one call and leaves the result of every quote that fails empty.
	function tryMulticall(bytes[] calldata data) external returns (bytes[] memory results)
	{
		results = new bytes[](data.length);
		for (uint256 i = 0; i < data.length; ++i) {
			(bool isSuccessful, bytes memory result) = address(this).delegatecall(data[i]);
			if (isSuccessful) results[i] = result;
		}
	}

	/// Returns the output of selling an exact amount through one pool.
	function quoteExactInputSingle(QuoteExactInputSingleParams memory params) external returns (
		uint256 amountOut,
		uint160 sqrtPriceX96After,
		int24 tickAfter
	)
	{
		return _quoteSale(params.tokenIn, params.tokenOut, params.fee, params.amountIn, params.sqrtPriceLimitX96);
	}

	/// Returns the cost of buying an exact amount through one pool.
	function quoteExactOutputSingle(QuoteExactOutputSingleParams memory params) external returns (
		uint256 amountIn,
		uint160 sqrtPriceX96After,
		int24 tickAfter
	)
	{
		return _quotePurchase(params.tokenIn, params.tokenOut, params.fee, params.amountOut, params.sqrtPriceLimitX96);
	}

	/// Cancels a simulated swap and passes its result back inside the revert data.
	function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external view
	{
		(int256 amountIn, int256 amountOut) = amount0Delta > 0 ? (amount0Delta, amount1Delta) : (amount1Delta, amount0Delta);
		(uint160 sqrtPriceX96After, int24 tickAfter, , , ) = IUniswapV3Pool(msg.sender).slot0();

		bytes memory result = abi.encode(amountIn, -amountOut, sqrtPriceX96After, tickAfter);
		assembly {
			revert(add(result, 32), mload(result))
		}
	}

	/// Returns the output of a simulated sale to one pool, with the price and tick after it.
	function _quoteSale(
		address tokenIn,
		address tokenOut,
		uint24 fee,
		uint256 amountIn,
		uint160 sqrtPriceLimitX96
	) private returns (uint256 amountOut, uint160 sqrtPriceX96After, int24 tickAfter)
	{
		(, amountOut, sqrtPriceX96After, tickAfter) =
			_simulateSwap(tokenIn, tokenOut, fee, amountIn.toInt256(), sqrtPriceLimitX96);
	}

	/// Returns the cost of a simulated purchase from one pool, with the price and tick after it.
	function _quotePurchase(
		address tokenIn,
		address tokenOut,
		uint24 fee,
		uint256 amountOut,
		uint160 sqrtPriceLimitX96
	) private returns (uint256 amountIn, uint160 sqrtPriceX96After, int24 tickAfter)
	{
		uint256 amountReceived;
		(amountIn, amountReceived, sqrtPriceX96After, tickAfter) =
			_simulateSwap(tokenIn, tokenOut, fee, -amountOut.toInt256(), sqrtPriceLimitX96);

		if (amountReceived < amountOut && sqrtPriceLimitX96 == 0) revert TooLittleReceived(amountReceived);
	}

	/// Starts a swap that the callback cancels, and reads its result from the revert data.
	function _simulateSwap(
		address tokenIn,
		address tokenOut,
		uint24 fee,
		int256 amountSpecified,
		uint160 sqrtPriceLimitX96
	) private returns (uint256 amountIn, uint256 amountOut, uint160 sqrtPriceX96After, int24 tickAfter)
	{
		IUniswapV3Pool pool = _getPool(tokenIn, tokenOut, fee);
		bool zeroForOne = tokenIn < tokenOut;

		try pool.swap(
			address(this),
			zeroForOne,
			amountSpecified,
			PriceLimit.orFurthest(sqrtPriceLimitX96, zeroForOne),
			""
		) {} catch (bytes memory reason) {
			return abi.decode(reason, (uint256, uint256, uint160, int24));
		}
	}
}
