// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3FlashCallback} from "../../contracts/interfaces/callback/IUniswapV3FlashCallback.sol";
import {IUniswapV3MintCallback} from "../../contracts/interfaces/callback/IUniswapV3MintCallback.sol";
import {IUniswapV3SwapCallback} from "../../contracts/interfaces/callback/IUniswapV3SwapCallback.sol";
import {LiquidityAmounts} from "../../contracts/periphery/libraries/LiquidityAmounts.sol";
import {ProtocolFixture} from "./ProtocolFixture.sol";

abstract contract PoolFixture is
	ProtocolFixture,
	IUniswapV3MintCallback,
	IUniswapV3SwapCallback,
	IUniswapV3FlashCallback
{
	UniswapV3Pool internal pool;
	bool internal paysToken0;
	bool internal paysToken1;

	/// Creates a WETH and USDC pool at a price of 5000 and funds the test contract to use it directly.
	function setUp() public virtual override
	{
		super.setUp();

		pool = _createPool(weth, usdc, FEE, 5000);
		weth.mint(address(this), 1_000 ether);
		usdc.mint(address(this), 5_000_000 ether);
		(paysToken0, paysToken1) = (true, true);
	}

	/// Pays for liquidity, unless a test has switched the payment off.
	function uniswapV3MintCallback(uint256 amount0, uint256 amount1, bytes calldata) external virtual
	{
		_pay(amount0, amount1);
	}

	/// Pays for a swap, unless a test has switched the payment off.
	function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external virtual
	{
		_pay(amount0Delta > 0 ? uint256(amount0Delta) : 0, amount1Delta > 0 ? uint256(amount1Delta) : 0);
	}

	/// Returns flash loans with their fees, unless a test has switched the payment off.
	function uniswapV3FlashCallback(uint256 fee0, uint256 fee1, bytes calldata data) external virtual
	{
		(uint256 borrowed0, uint256 borrowed1) = abi.decode(data, (uint256, uint256));
		_pay(borrowed0 + fee0, borrowed1 + fee1);
	}

	/// Adds the liquidity that two amounts can fund and returns it with the amounts that were taken.
	function _addLiquidity(
		int24 lowerTick,
		int24 upperTick,
		uint256 amount0Desired,
		uint256 amount1Desired
	) internal returns (uint128 liquidity, uint256 amount0, uint256 amount1)
	{
		liquidity = _liquidityFor(lowerTick, upperTick, amount0Desired, amount1Desired);
		(amount0, amount1) = pool.mint(address(this), lowerTick, upperTick, liquidity, "");
	}

	/// Returns the liquidity that two amounts can fund in a range at the current price.
	function _liquidityFor(
		int24 lowerTick,
		int24 upperTick,
		uint256 amount0,
		uint256 amount1
	) internal view returns (uint128)
	{
		(uint160 sqrtPriceX96, , , , ) = pool.slot0();

		return LiquidityAmounts.getLiquidityForAmounts(
			sqrtPriceX96,
			TickMath.getSqrtRatioAtTick(lowerTick),
			TickMath.getSqrtRatioAtTick(upperTick),
			amount0,
			amount1
		);
	}

	/// Swaps without a price limit and returns the change in the pool balances.
	function _swap(bool zeroForOne, int256 amountSpecified) internal returns (int256 amount0, int256 amount1)
	{
		return pool.swap(
			address(this),
			zeroForOne,
			amountSpecified,
			zeroForOne ? TickMath.MIN_SQRT_RATIO + 1 : TickMath.MAX_SQRT_RATIO - 1,
			""
		);
	}

	/// Sends the pool the tokens that the test is set to pay.
	function _pay(uint256 amount0, uint256 amount1) private
	{
		if (paysToken0) weth.transfer(address(pool), amount0);
		if (paysToken1) usdc.transfer(address(pool), amount1);
	}
}
