// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IUniswapV3Factory} from "../interfaces/IUniswapV3Factory.sol";
import {IUniswapV3PoolDeployer} from "../interfaces/IUniswapV3PoolDeployer.sol";
import {UniswapV3Pool} from "./UniswapV3Pool.sol";

contract UniswapV3Factory is IUniswapV3Factory, IUniswapV3PoolDeployer {
	PoolParameters public parameters;
	mapping(uint24 => uint24) public fees;
	mapping(address => mapping(address => mapping(uint24 => address))) public pools;

	/// Registers the supported fee tiers with their tick spacings.
	constructor()
	{
		fees[100] = 1;
		fees[500] = 10;
		fees[3000] = 60;
		fees[10000] = 200;
	}

	/// Deploys and registers the pool of a token pair and fee.
	function createPool(address tokenX, address tokenY, uint24 fee) external returns (address pool)
	{
		(address token0, address token1) = _validatePool(tokenX, tokenY, fee);
		if (pools[token0][token1][fee] != address(0)) revert PoolAlreadyExists();

		parameters = PoolParameters({
			factory: address(this),
			token0: token0,
			token1: token1,
			tickSpacing: fees[fee],
			fee: fee
		});
		pool = address(new UniswapV3Pool{salt: keccak256(abi.encodePacked(token0, token1, fee))}());
		delete parameters;

		pools[token0][token1][fee] = pool;
		pools[token1][token0][fee] = pool;

		emit PoolCreated(token0, token1, fee, pool);
	}

	/// Returns the pool of a token pair and fee after checking that such a pool is allowed.
	function getPoolAddress(address tokenA, address tokenB, uint24 fee) external view returns (address pool)
	{
		(address token0, address token1) = _validatePool(tokenA, tokenB, fee);
		return pools[token0][token1][fee];
	}

	/// Returns the hash of the pool creation code, from which every pool address is derived.
	function poolInitCodeHash() external pure returns (bytes32)
	{
		return keccak256(type(UniswapV3Pool).creationCode);
	}

	/// Checks that a pool may exist for a token pair and fee, and returns the tokens in address order.
	function _validatePool(address tokenA, address tokenB, uint24 fee) private view returns (address token0, address token1)
	{
		if (tokenA == tokenB) revert TokensMustBeDifferent();
		if (fees[fee] == 0) revert UnsupportedFee();

		(token0, token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
		if (token0 == address(0)) revert ZeroAddressNotAllowed();
	}
}
