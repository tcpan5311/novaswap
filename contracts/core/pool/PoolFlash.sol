// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IUniswapV3FlashCallback} from "../../interfaces/callback/IUniswapV3FlashCallback.sol";
import {FullMath} from "../libraries/FullMath.sol";
import {SwapMath} from "../libraries/SwapMath.sol";
import {PoolStorage} from "./PoolStorage.sol";

abstract contract PoolFlash is PoolStorage {
	using SafeERC20 for IERC20;

	/// Lends tokens to the caller for the duration of the flash callback and checks that they return with the fee.
	function flash(uint256 amount0, uint256 amount1, bytes calldata data) external nonReentrant
	{
		uint256 fee0 = FullMath.mulDivRoundingUp(amount0, fee, SwapMath.FEE_DENOMINATOR);
		uint256 fee1 = FullMath.mulDivRoundingUp(amount1, fee, SwapMath.FEE_DENOMINATOR);
		uint256 balance0Before = _balanceOf(token0);
		uint256 balance1Before = _balanceOf(token1);

		if (amount0 > 0) IERC20(token0).safeTransfer(msg.sender, amount0);
		if (amount1 > 0) IERC20(token1).safeTransfer(msg.sender, amount1);

		IUniswapV3FlashCallback(msg.sender).uniswapV3FlashCallback(fee0, fee1, data);

		if (_balanceOf(token0) < balance0Before + fee0) revert FlashLoanNotPaid();
		if (_balanceOf(token1) < balance1Before + fee1) revert FlashLoanNotPaid();

		emit Flash(msg.sender, amount0, amount1);
	}
}
