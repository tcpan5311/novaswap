// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IUniswapV3SwapCallback {
	/// Pays the pool the token whose delta is positive, which is the input of the swap.
	function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external;
}
