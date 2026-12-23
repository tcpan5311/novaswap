// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

library LiquidityMath {
	/// Applies a signed change to an amount of liquidity.
	function addLiquidity(uint128 liquidity, int128 liquidityDelta) internal pure returns (uint128)
	{
		return liquidityDelta < 0 ? liquidity - uint128(-liquidityDelta) : liquidity + uint128(liquidityDelta);
	}
}
