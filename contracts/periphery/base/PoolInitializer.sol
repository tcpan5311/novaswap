// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {IPoolInitializer} from "../../interfaces/base/IPoolInitializer.sol";
import {IUniswapV3Factory} from "../../interfaces/IUniswapV3Factory.sol";
import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";
import {PoolResolver} from "./PoolResolver.sol";

abstract contract PoolInitializer is IPoolInitializer, PoolResolver {
	/// Creates a pool unless it exists, gives it a price unless it has one, and lets it store a number of past prices.
	function createAndInitializePoolIfNecessary(CreatePoolParams calldata params) external returns (address pool)
	{
		pool = IUniswapV3Factory(factory).getPoolAddress(params.tokenA, params.tokenB, params.fee);
		if (pool == address(0)) pool = IUniswapV3Factory(factory).createPool(params.tokenA, params.tokenB, params.fee);

		(uint160 sqrtPriceX96, , , , ) = IUniswapV3Pool(pool).slot0();
		if (sqrtPriceX96 == 0) IUniswapV3Pool(pool).initialize(params.sqrtPriceX96);

		IUniswapV3Pool(pool).increaseObservationCardinalityNext(params.observationCardinalityNext);
	}
}
