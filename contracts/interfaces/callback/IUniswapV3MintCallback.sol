// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IUniswapV3MintCallback {
	/// Pays the pool the tokens that it asks for in exchange for new liquidity.
	function uniswapV3MintCallback(uint256 amount0, uint256 amount1, bytes calldata data) external;
}
