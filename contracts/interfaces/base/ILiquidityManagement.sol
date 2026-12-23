// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {IUniswapV3MintCallback} from "../callback/IUniswapV3MintCallback.sol";
import {IPoolResolver} from "./IPoolResolver.sol";

interface ILiquidityManagement is IPoolResolver, IUniswapV3MintCallback {
	error CallerIsNotPool();
	error SlippageCheckFailed(uint256 amount0, uint256 amount1);

	/// Returns the address of the pool of a token pair and fee, whether or not it has been created.
	function getPoolAddress(address token0, address token1, uint24 fee) external view returns (address poolAddress);
}
