// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

library TickBitmap {
	/// Switches the bit of a tick on or off.
	function flipTick(mapping(int16 => uint256) storage self, int24 tick, int24 tickSpacing) internal
	{
		require(tick % tickSpacing == 0);

		(int16 wordPosition, uint8 bitPosition) = _position(tick / tickSpacing);
		self[wordPosition] ^= 1 << bitPosition;
	}

	/// Returns the nearest tick in use at or below a tick, or above it, stopping at the end of the bitmap word.
	function nextInitializedTickWithinOneWord(
		mapping(int16 => uint256) storage self,
		int24 tick,
		int24 tickSpacing,
		bool lte
	) internal view returns (int24 next, bool initialized)
	{
		int24 compressed = tick / tickSpacing;
		if (tick < 0 && tick % tickSpacing != 0) --compressed;

		(next, initialized) = lte ? _searchDown(self, compressed) : _searchUp(self, compressed + 1);
		next *= tickSpacing;
	}

	/// Returns the nearest bit that is set at or below a position, or the first position of the word.
	function _searchDown(mapping(int16 => uint256) storage self, int24 compressed) private view returns (int24 next, bool initialized)
	{
		(int16 wordPosition, uint8 bitPosition) = _position(compressed);
		uint256 word = self[wordPosition] & (type(uint256).max >> (255 - bitPosition));

		initialized = word != 0;
		next = compressed - int24(uint24(bitPosition)) + (initialized ? _highestBit(word) : int24(0));
	}

	/// Returns the nearest bit that is set at or above a position, or the last position of the word.
	function _searchUp(mapping(int16 => uint256) storage self, int24 compressed) private view returns (int24 next, bool initialized)
	{
		(int16 wordPosition, uint8 bitPosition) = _position(compressed);
		uint256 word = self[wordPosition] & (type(uint256).max << bitPosition);

		initialized = word != 0;
		next = compressed - int24(uint24(bitPosition)) + (initialized ? _lowestBit(word) : int24(255));
	}

	/// Splits a tick index into its bitmap word and the bit within that word.
	function _position(int24 compressed) private pure returns (int16 wordPosition, uint8 bitPosition)
	{
		wordPosition = int16(compressed >> 8);
		bitPosition = uint8(uint24(compressed));
	}

	/// Returns the index of the highest bit that is set in a non-zero word.
	function _highestBit(uint256 word) private pure returns (int24)
	{
		return int24(uint24(Math.log2(word)));
	}

	/// Returns the index of the lowest bit that is set in a non-zero word.
	function _lowestBit(uint256 word) private pure returns (int24)
	{
		return _highestBit(word & (~word + 1));
	}
}
