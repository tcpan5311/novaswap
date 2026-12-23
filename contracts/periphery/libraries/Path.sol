// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {BytesLib} from "solidity-bytes-utils/contracts/BytesLib.sol";

library Path {
	using BytesLib for bytes;

	uint256 private constant ADDRESS_SIZE = 20;
	uint256 private constant FEE_SIZE = 3;
	uint256 private constant HOP_SIZE = ADDRESS_SIZE + FEE_SIZE;
	uint256 private constant POOL_SIZE = HOP_SIZE + ADDRESS_SIZE;

	/// Tells whether a path runs through two or more pools.
	function hasMultiplePools(bytes memory path) internal pure returns (bool)
	{
		return path.length >= POOL_SIZE + HOP_SIZE;
	}

	/// Tells whether a path is complete and leads from one token to another.
	function connects(bytes memory path, address tokenA, address tokenB) internal pure returns (bool)
	{
		bool isComplete = path.length >= POOL_SIZE && (path.length - ADDRESS_SIZE) % HOP_SIZE == 0;

		return isComplete && path.toAddress(0) == tokenA && path.toAddress(path.length - ADDRESS_SIZE) == tokenB;
	}

	/// Returns the number of pools in a path.
	function numPools(bytes memory path) internal pure returns (uint256)
	{
		return (path.length - ADDRESS_SIZE) / HOP_SIZE;
	}

	/// Returns the part of a path that describes its first pool.
	function getFirstPool(bytes memory path) internal pure returns (bytes memory)
	{
		return path.slice(0, POOL_SIZE);
	}

	/// Returns a path without its first token and fee.
	function skipToken(bytes memory path) internal pure returns (bytes memory)
	{
		return path.slice(HOP_SIZE, path.length - HOP_SIZE);
	}

	/// Returns a path without its last token and fee.
	function skipLastToken(bytes memory path) internal pure returns (bytes memory)
	{
		return path.slice(0, path.length - HOP_SIZE);
	}

	/// Returns the tokens and the fee of the first pool in a path.
	function decodeFirstPool(bytes memory path) internal pure returns (address tokenIn, address tokenOut, uint24 fee)
	{
		return _decodePool(path, 0);
	}

	/// Returns the tokens and the fee of the last pool in a path.
	function decodeLastPool(bytes memory path) internal pure returns (address tokenIn, address tokenOut, uint24 fee)
	{
		return _decodePool(path, path.length - POOL_SIZE);
	}

	/// Reads the tokens and the fee of the pool that starts at an offset.
	function _decodePool(bytes memory path, uint256 offset) private pure returns (address tokenIn, address tokenOut, uint24 fee)
	{
		tokenIn = path.toAddress(offset);
		fee = _toUint24(path, offset + ADDRESS_SIZE);
		tokenOut = path.toAddress(offset + HOP_SIZE);
	}

	/// Reads a three byte number at an offset.
	function _toUint24(bytes memory data, uint256 offset) private pure returns (uint24 value)
	{
		require(data.length >= offset + FEE_SIZE, "toUint24_outOfBounds");

		assembly {
			value := mload(add(add(data, 3), offset))
		}
	}
}
