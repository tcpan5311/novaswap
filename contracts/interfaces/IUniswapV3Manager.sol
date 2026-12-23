// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {ILiquidityManagement} from "./base/ILiquidityManagement.sol";
import {IMulticall} from "./base/IMulticall.sol";
import {ISelfPermit} from "./base/ISelfPermit.sol";
import {IUniswapV3SwapCallback} from "./callback/IUniswapV3SwapCallback.sol";

interface IUniswapV3Manager is ILiquidityManagement, IMulticall, ISelfPermit, IUniswapV3SwapCallback {
	struct GetPositionParams {
		address tokenA;
		address tokenB;
		uint24 fee;
		address owner;
		int24 lowerTick;
		int24 upperTick;
	}

	struct MintParams {
		address tokenA;
		address tokenB;
		uint24 fee;
		int24 lowerTick;
		int24 upperTick;
		uint256 amount0Desired;
		uint256 amount1Desired;
		uint256 amount0Min;
		uint256 amount1Min;
	}

	struct SwapExactInputSingleParams {
		address tokenIn;
		address tokenOut;
		uint24 fee;
		uint256 amountIn;
		uint160 sqrtPriceLimitX96;
	}

	struct SwapExactOutputSingleParams {
		address tokenIn;
		address tokenOut;
		uint24 fee;
		uint256 amountOut;
		uint256 amountInMaximum;
		uint160 sqrtPriceLimitX96;
	}

	struct SwapExactInputParams {
		bytes path;
		address recipient;
		uint256 amountIn;
		uint256 minAmountOut;
	}

	struct SwapExactOutputParams {
		bytes path;
		address recipient;
		uint256 amountOut;
		uint256 maxAmountIn;
	}

	struct SwapCallbackData {
		bytes path;
		address payer;
	}

	error TooLittleReceived(uint256 amountOut);
	error TooMuchRequested(uint256 amountIn, uint256 maxAmountIn);

	/// Returns the liquidity, fee checkpoints and owed tokens of a position in a pool.
	function getPosition(GetPositionParams calldata params) external view returns (
		uint128 liquidity,
		uint256 feeGrowthInside0LastX128,
		uint256 feeGrowthInside1LastX128,
		uint128 tokensOwed0,
		uint128 tokensOwed1
	);

	/// Adds liquidity to a pool as a position that the caller owns directly.
	function mint(MintParams calldata params) external returns (uint256 amount0, uint256 amount1);

	/// Sells an exact amount through one pool and sends the output to the caller.
	function swapExactInputSingle(SwapExactInputSingleParams calldata params) external returns (uint256 amountOut);

	/// Buys an exact amount through one pool for the caller without spending more than the maximum.
	function swapExactOutputSingle(SwapExactOutputSingleParams calldata params) external returns (uint256 amountIn);

	/// Sells an exact amount along a path of pools and requires a minimum output.
	function swapExactInput(SwapExactInputParams calldata params) external returns (uint256 amountOut);

	/// Buys an exact amount along a path of pools without spending more than the maximum.
	function swapExactOutput(SwapExactOutputParams calldata params) external returns (uint256 amountIn);
}
