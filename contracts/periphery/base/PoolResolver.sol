// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {Create2} from "@openzeppelin/contracts/utils/Create2.sol";

import {IPoolResolver} from "../../interfaces/base/IPoolResolver.sol";
import {IUniswapV3Factory} from "../../interfaces/IUniswapV3Factory.sol";
import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";

abstract contract PoolResolver is IPoolResolver {
	address public immutable factory;
	bytes32 private immutable poolInitCodeHash;

	/// Remembers the factory and the hash of the pool code that it deploys.
	constructor(address factory_)
	{
		factory = factory_;
		poolInitCodeHash = IUniswapV3Factory(factory_).poolInitCodeHash();
	}

	/// Derives the pool of a token pair and fee from the factory address, without checking that it exists.
	function _getPool(address tokenA, address tokenB, uint24 fee) internal view returns (IUniswapV3Pool)
	{
		(address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
		require(token0 < token1);

		bytes32 salt = keccak256(abi.encodePacked(token0, token1, fee));
		return IUniswapV3Pool(Create2.computeAddress(salt, poolInitCodeHash, factory));
	}
}
