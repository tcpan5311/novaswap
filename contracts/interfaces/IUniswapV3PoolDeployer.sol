// SPDX-License-Identifier: BUSL-1.1
pragma solidity >=0.8.4;

interface IUniswapV3PoolDeployer {
	struct PoolParameters {
		address factory;
		address token0;
		address token1;
		uint24 tickSpacing;
		uint24 fee;
	}

	/// Returns the settings of the pool that is being deployed.
	function parameters() external view returns (address factory, address token0, address token1, uint24 tickSpacing, uint24 fee);
}
