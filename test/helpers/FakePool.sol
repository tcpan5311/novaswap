// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3MintCallback} from "../../contracts/interfaces/callback/IUniswapV3MintCallback.sol";
import {IUniswapV3SwapCallback} from "../../contracts/interfaces/callback/IUniswapV3SwapCallback.sol";

contract FakePool {
	address public immutable token0;
	address public immutable token1;
	uint24 public immutable fee;

	/// Copies the public settings of a real pool.
	constructor(address token0_, address token1_, uint24 fee_)
	{
		(token0, token1, fee) = (token0_, token1_, fee_);
	}

	/// Asks a contract to pay for liquidity that does not exist.
	function requestMintPayment(address target, uint256 amount0, uint256 amount1, bytes calldata data) external
	{
		IUniswapV3MintCallback(target).uniswapV3MintCallback(amount0, amount1, data);
	}

	/// Asks a contract to pay for a swap that did not happen.
	function requestSwapPayment(address target, int256 amount0Delta, int256 amount1Delta, bytes calldata data) external
	{
		IUniswapV3SwapCallback(target).uniswapV3SwapCallback(amount0Delta, amount1Delta, data);
	}
}
