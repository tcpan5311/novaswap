import { clampSqrtRatio } from "./price_math"
import { getSqrtRatioAtTick } from "./tick_math"
import type { TickRange } from "./tick_math"

const Q96 = 2n ** 96n
const BASIS_POINTS = 10_000

export type PairSide = "token0" | "token1"

export interface TokenAmounts {
	amount0: bigint
	amount1: bigint
}

/** Creates the amounts of both tokens of a pair. */
export const createTokenAmounts = (amount0: bigint, amount1: bigint): TokenAmounts =>
	({ amount0, amount1 })

/** Divides two numbers and rounds the result up. */
const divideRoundingUp = (dividend: bigint, divisor: bigint): bigint =>
	(dividend + divisor - 1n) / divisor

/** Returns the smaller of two numbers. */
const getSmaller = (a: bigint, b: bigint): bigint =>
	a < b ? a : b

/** Returns the price inside a range that is closest to the given one. */
const clampToRange = (sqrtRatioX96: bigint, range: TickRange): bigint =>
{
	const lowerRatio = getSqrtRatioAtTick(range.lowerTick)
	const upperRatio = getSqrtRatioAtTick(range.upperTick)
	if (sqrtRatioX96 < lowerRatio) return lowerRatio

	return getSmaller(sqrtRatioX96, upperRatio)
}

/** Returns the token0 that liquidity holds between two prices, rounded up for deposits. */
const getAmount0 = (lowerRatio: bigint, upperRatio: bigint, liquidity: bigint, roundUp: boolean): bigint =>
{
	const product = liquidity * Q96 * (upperRatio - lowerRatio)

	return roundUp ? divideRoundingUp(divideRoundingUp(product, upperRatio), lowerRatio) : product / upperRatio / lowerRatio
}

/** Returns the token1 that liquidity holds between two prices, rounded up for deposits. */
const getAmount1 = (lowerRatio: bigint, upperRatio: bigint, liquidity: bigint, roundUp: boolean): bigint =>
{
	const product = liquidity * (upperRatio - lowerRatio)

	return roundUp ? divideRoundingUp(product, Q96) : product / Q96
}

/** Returns the liquidity that an amount of token0 funds between two prices. */
const getLiquidityForAmount0 = (lowerRatio: bigint, upperRatio: bigint, amount0: bigint): bigint =>
	amount0 * (lowerRatio * upperRatio / Q96) / (upperRatio - lowerRatio)

/** Returns the liquidity that an amount of token1 funds between two prices. */
const getLiquidityForAmount1 = (lowerRatio: bigint, upperRatio: bigint, amount1: bigint): bigint =>
	amount1 * Q96 / (upperRatio - lowerRatio)

/** Returns the most liquidity that two amounts can fund in a range at the current price. */
export const getLiquidityForAmounts = (sqrtRatioX96: bigint, range: TickRange, amounts: TokenAmounts): bigint =>
{
	const lowerRatio = getSqrtRatioAtTick(range.lowerTick)
	const upperRatio = getSqrtRatioAtTick(range.upperTick)
	if (sqrtRatioX96 <= lowerRatio) return getLiquidityForAmount0(lowerRatio, upperRatio, amounts.amount0)
	if (sqrtRatioX96 >= upperRatio) return getLiquidityForAmount1(lowerRatio, upperRatio, amounts.amount1)

	return getSmaller(
		getLiquidityForAmount0(sqrtRatioX96, upperRatio, amounts.amount0),
		getLiquidityForAmount1(lowerRatio, sqrtRatioX96, amounts.amount1),
	)
}

/** Returns the tokens that liquidity in a range holds at the current price, rounded up for deposits. */
export const getAmountsForLiquidity = (sqrtRatioX96: bigint, range: TickRange, liquidity: bigint, roundUp: boolean): TokenAmounts =>
{
	const currentRatio = clampToRange(sqrtRatioX96, range)

	return createTokenAmounts(
		getAmount0(currentRatio, getSqrtRatioAtTick(range.upperTick), liquidity, roundUp),
		getAmount1(getSqrtRatioAtTick(range.lowerTick), currentRatio, liquidity, roundUp),
	)
}

/** Tells whether a deposit into a range needs the given token at the current price. */
export const isTokenNeeded = (sqrtRatioX96: bigint, range: TickRange, side: PairSide): boolean =>
	side === "token0"
		? sqrtRatioX96 < getSqrtRatioAtTick(range.upperTick)
		: sqrtRatioX96 > getSqrtRatioAtTick(range.lowerTick)

/** Completes a deposit by adding the amount of the other token that belongs to a typed amount. */
export const getDepositAmounts = (sqrtRatioX96: bigint, range: TickRange, side: PairSide, amount: bigint): TokenAmounts =>
{
	if (!isTokenNeeded(sqrtRatioX96, range, side)) return createTokenAmounts(0n, 0n)

	const currentRatio = clampToRange(sqrtRatioX96, range)
	if (side === "token0") {
		const liquidity = getLiquidityForAmount0(currentRatio, getSqrtRatioAtTick(range.upperTick), amount)
		return createTokenAmounts(amount, getAmount1(getSqrtRatioAtTick(range.lowerTick), currentRatio, liquidity, true))
	}

	const liquidity = getLiquidityForAmount1(getSqrtRatioAtTick(range.lowerTick), currentRatio, amount)
	return createTokenAmounts(getAmount0(currentRatio, getSqrtRatioAtTick(range.upperTick), liquidity, true), amount)
}

/** Moves a square root price by a share of the price, given in hundredths of a percent. */
const shiftPrice = (sqrtRatioX96: bigint, basisPoints: number): bigint =>
{
	const factor = Math.sqrt(Math.max(1 + basisPoints / BASIS_POINTS, 0))

	return clampSqrtRatio(sqrtRatioX96 * BigInt(Math.floor(factor * Number.MAX_SAFE_INTEGER)) / BigInt(Number.MAX_SAFE_INTEGER))
}

/** Returns the least amounts that liquidity in a range holds when the price moves by up to the allowed slippage. */
export const getMinimumAmounts = (sqrtRatioX96: bigint, range: TickRange, liquidity: bigint, slippage: number): TokenAmounts =>
	createTokenAmounts(
		getAmountsForLiquidity(shiftPrice(sqrtRatioX96, slippage), range, liquidity, false).amount0,
		getAmountsForLiquidity(shiftPrice(sqrtRatioX96, -slippage), range, liquidity, false).amount1,
	)

/** Returns the part of an amount that is left after the allowed slippage. */
export const subtractSlippage = (amount: bigint, slippage: number): bigint =>
	amount * BigInt(BASIS_POINTS - slippage) / BigInt(BASIS_POINTS)

/** Returns an amount together with the allowed slippage, rounded up. */
export const addSlippage = (amount: bigint, slippage: number): bigint =>
	divideRoundingUp(amount * BigInt(BASIS_POINTS + slippage), BigInt(BASIS_POINTS))
