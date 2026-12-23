// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {TickMath} from "../../core/libraries/TickMath.sol";
import {ILiquidityManagement} from "../../interfaces/base/ILiquidityManagement.sol";
import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";
import {LiquidityAmounts} from "../libraries/LiquidityAmounts.sol";
import {PoolResolver} from "./PoolResolver.sol";

abstract contract LiquidityManagement is ILiquidityManagement, PoolResolver {
	using SafeERC20 for IERC20;

	struct LiquidityRequest {
		IUniswapV3Pool pool;
		address owner;
		int24 lowerTick;
		int24 upperTick;
		uint256 amount0Desired;
		uint256 amount1Desired;
		uint256 amount0Min;
		uint256 amount1Min;
	}

	/// Returns the address of the pool of a token pair and fee, whether or not it has been created.
	function getPoolAddress(address token0, address token1, uint24 fee) external view returns (address poolAddress)
	{
		return address(_getPool(token0, token1, fee));
	}

	/// Pays a pool for new liquidity from the wallet of whoever asked for it.
	function uniswapV3MintCallback(uint256 amount0, uint256 amount1, bytes calldata data) external
	{
		IUniswapV3Pool.CallbackData memory payment = abi.decode(data, (IUniswapV3Pool.CallbackData));
		_requirePoolCaller(payment.token0, payment.token1, IUniswapV3Pool(msg.sender).fee());

		_pay(payment.token0, payment.payer, amount0);
		_pay(payment.token1, payment.payer, amount1);
	}

	/// Adds the liquidity that the desired amounts can fund and enforces the minimum amounts.
	function _addLiquidity(LiquidityRequest memory request) internal returns (uint128 liquidity, uint256 amount0, uint256 amount1)
	{
		(uint160 sqrtPriceX96, , , , ) = request.pool.slot0();

		liquidity = LiquidityAmounts.getLiquidityForAmounts(
			sqrtPriceX96,
			TickMath.getSqrtRatioAtTick(request.lowerTick),
			TickMath.getSqrtRatioAtTick(request.upperTick),
			request.amount0Desired,
			request.amount1Desired
		);

		(amount0, amount1) = request.pool.mint(
			request.owner,
			request.lowerTick,
			request.upperTick,
			liquidity,
			abi.encode(IUniswapV3Pool.CallbackData({
				token0: request.pool.token0(),
				token1: request.pool.token1(),
				payer: msg.sender
			}))
		);

		if (amount0 < request.amount0Min || amount1 < request.amount1Min) revert SlippageCheckFailed(amount0, amount1);
	}

	/// Pays the calling pool, from this contract or from the allowance of another payer.
	function _pay(address token, address payer, uint256 amount) internal
	{
		if (payer == address(this)) IERC20(token).safeTransfer(msg.sender, amount);
		else IERC20(token).safeTransferFrom(payer, msg.sender, amount);
	}

	/// Rejects a callback that does not come from the pool of the given token pair and fee.
	function _requirePoolCaller(address tokenA, address tokenB, uint24 fee) internal view
	{
		if (msg.sender != address(_getPool(tokenA, tokenB, fee))) revert CallerIsNotPool();
	}
}
