// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {IPoolResolver} from "./base/IPoolResolver.sol";
import {IUniswapV3SwapCallback} from "./callback/IUniswapV3SwapCallback.sol";

interface IUniswapV3Quoter is IPoolResolver, IUniswapV3SwapCallback {
	struct QuoteExactInputSingleParams {
		address tokenIn;
		address tokenOut;
		uint24 fee;
		uint256 amountIn;
		uint160 sqrtPriceLimitX96;
	}

	struct QuoteExactOutputSingleParams {
		address tokenIn;
		address tokenOut;
		uint24 fee;
		uint256 amountOut;
		uint160 sqrtPriceLimitX96;
	}

	error TooLittleReceived(uint256 amountOut);

	/// Returns the output of selling an exact amount along a path, with the result of every pool in path order.
	function quoteExactInput(bytes memory path, uint256 amountIn) external returns (
		uint256 amountOut,
		uint160[] memory sqrtPriceX96AfterList,
		int24[] memory tickAfterList,
		uint256[] memory amountOutList
	);

	/// Returns the cost of buying an exact amount along a path, with the result of every pool in path order.
	function quoteExactOutput(bytes memory path, uint256 amountOut) external returns (
		uint256 amountIn,
		uint160[] memory sqrtPriceX96AfterList,
		int24[] memory tickAfterList,
		uint256[] memory amountInList
	);

	/// Runs several quotes in one call and leaves the result of every quote that fails empty.
	function tryMulticall(bytes[] calldata data) external returns (bytes[] memory results);

	/// Returns the output of selling an exact amount through one pool.
	function quoteExactInputSingle(QuoteExactInputSingleParams memory params) external returns (
		uint256 amountOut,
		uint160 sqrtPriceX96After,
		int24 tickAfter
	);

	/// Returns the cost of buying an exact amount through one pool.
	function quoteExactOutputSingle(QuoteExactOutputSingleParams memory params) external returns (
		uint256 amountIn,
		uint160 sqrtPriceX96After,
		int24 tickAfter
	);
}
