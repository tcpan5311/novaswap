import { parseUnits } from "ethers"
import { MAX_SQRT_RATIO, MIN_SQRT_RATIO, getSqrtRatioAtTick, getTickAtSqrtRatio } from "./tick_math"

const Q96 = 2 ** 96
const Q192 = 2n ** 192n

export const PRICE_DECIMALS = 18

export interface PairDecimals {
	decimals0: number
	decimals1: number
}

/** Creates the decimals of a token pair in pool order. */
export const createPairDecimals = (decimals0: number, decimals1: number): PairDecimals =>
	({ decimals0, decimals1 })

/** Returns the largest whole number whose square does not exceed the given number. */
const getSquareRoot = (value: bigint): bigint =>
{
	if (value < 2n) return value

	let root = 2n ** BigInt(Math.ceil(value.toString(2).length / 2))
	let next = (root + value / root) / 2n
	while (next < root) {
		root = next
		next = (root + value / root) / 2n
	}

	return root
}

/** Moves a square root price to the nearest one that a pool supports. */
export const clampSqrtRatio = (sqrtRatioX96: bigint): bigint =>
{
	if (sqrtRatioX96 < MIN_SQRT_RATIO) return MIN_SQRT_RATIO
	if (sqrtRatioX96 >= MAX_SQRT_RATIO) return MAX_SQRT_RATIO - 1n

	return sqrtRatioX96
}

/** Converts a price of token0 in token1, written as a decimal number, to a square root price. */
export const priceToSqrtRatio = (price: string, decimals: PairDecimals): bigint =>
{
	const amount1 = parseUnits(price, PRICE_DECIMALS) * 10n ** BigInt(decimals.decimals1)
	const amount0 = 10n ** BigInt(PRICE_DECIMALS + decimals.decimals0)

	return getSquareRoot(amount1 * Q192 / amount0)
}

/** Converts a square root price to the price of token0 in token1. */
export const sqrtRatioToPrice = (sqrtRatioX96: bigint, decimals: PairDecimals): number =>
{
	const ratio = Number(sqrtRatioX96) / Q96

	return ratio * ratio * 10 ** (decimals.decimals0 - decimals.decimals1)
}

/** Returns the highest tick whose price does not exceed the given one. */
export const priceToTick = (price: string, decimals: PairDecimals): number =>
	getTickAtSqrtRatio(clampSqrtRatio(priceToSqrtRatio(price, decimals)))

/** Returns the price of token0 in token1 at a tick. */
export const tickToPrice = (tick: number, decimals: PairDecimals): number =>
	sqrtRatioToPrice(getSqrtRatioAtTick(tick), decimals)
