// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IUniswapV3Factory {
	error PoolAlreadyExists();
	error TokensMustBeDifferent();
	error UnsupportedFee();
	error ZeroAddressNotAllowed();

	event PoolCreated(address indexed token0, address indexed token1, uint24 indexed fee, address pool);

	/// Returns the tick spacing of a fee tier, or zero when the tier is not supported.
	function fees(uint24 fee) external view returns (uint24 tickSpacing);

	/// Returns the pool registered for a token pair and fee, or the zero address when there is none.
	function pools(address tokenA, address tokenB, uint24 fee) external view returns (address pool);

	/// Returns the hash of the pool creation code, from which every pool address is derived.
	function poolInitCodeHash() external pure returns (bytes32);

	/// Deploys and registers the pool of a token pair and fee.
	function createPool(address tokenX, address tokenY, uint24 fee) external returns (address pool);

	/// Returns the pool of a token pair and fee after checking that such a pool is allowed.
	function getPoolAddress(address tokenA, address tokenB, uint24 fee) external view returns (address pool);
}
