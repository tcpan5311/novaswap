// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {IPoolResolver} from "./IPoolResolver.sol";

interface IPoolInitializer is IPoolResolver {
	struct CreatePoolParams {
		address tokenA;
		address tokenB;
		uint24 fee;
		uint160 sqrtPriceX96;
		uint16 observationCardinalityNext;
	}

	/// Creates a pool unless it exists, gives it a price unless it has one, and lets it store a number of past prices.
	function createAndInitializePoolIfNecessary(CreatePoolParams calldata params) external returns (address pool);
}
