// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IUniswapV3FlashCallback {
	/// Uses the borrowed tokens and returns them to the pool together with the fees.
	function uniswapV3FlashCallback(uint256 fee0, uint256 fee1, bytes calldata data) external;
}
