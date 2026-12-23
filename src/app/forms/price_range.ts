import { priceToTick } from "../math/price_math"
import type { PairDecimals } from "../math/price_math"
import { createTickRange, getNearestUsableTick } from "../math/tick_math"
import type { TickRange } from "../math/tick_math"
import { formatPrice } from "../utils/formatting"

const DEFAULT_DISTANCE = 0.15
const LARGEST_DISTANCE = 0.25
const SMALLEST_WIDTH = 0.01
const STEP = 0.01

export type PriceBound = "min" | "max"

export interface PriceRange {
	min: string
	max: string
}

/** Creates a price range from the texts of its limits. */
const createPriceRange = (min: string, max: string): PriceRange =>
	({ min, max })

export const EMPTY_PRICE_RANGE = createPriceRange("", "")

/** Returns the number that is closest to a value within two limits. */
const clamp = (value: number, lowest: number, highest: number): number =>
	Math.max(lowest, Math.min(value, highest))

/** Returns the range that is suggested around the current price. */
export const getDefaultRange = (marketPrice: number): PriceRange =>
	createPriceRange(formatPrice(marketPrice * (1 - DEFAULT_DISTANCE)), formatPrice(marketPrice * (1 + DEFAULT_DISTANCE)))

/** Replaces the text of one limit and accepts everything that the user types. */
export const typePrice = (range: PriceRange, bound: PriceBound, text: string): PriceRange =>
	bound === "min" ? createPriceRange(text, range.max) : createPriceRange(range.min, text)

/** Moves one limit to a price, as far as the current price and the other limit allow. */
export const movePrice = (range: PriceRange, bound: PriceBound, price: number, marketPrice: number): PriceRange =>
{
	const width = marketPrice * SMALLEST_WIDTH
	const lowest = marketPrice * (1 - LARGEST_DISTANCE)
	const highest = marketPrice * (1 + LARGEST_DISTANCE)

	return bound === "min"
		? createPriceRange(formatPrice(clamp(price, lowest, Number(range.max) - width)), range.max)
		: createPriceRange(range.min, formatPrice(clamp(price, Number(range.min) + width, highest)))
}

/** Moves one limit up or down by a small step. */
export const stepPrice = (range: PriceRange, bound: PriceBound, direction: 1 | -1, marketPrice: number): PriceRange =>
	movePrice(range, bound, Number(range[bound]) * (1 + direction * STEP), marketPrice)

/** Turns a typed range into one that can be used, where an empty limit falls back to the suggested one. */
export const settleRange = (range: PriceRange, marketPrice: number): PriceRange =>
{
	const suggestion = getDefaultRange(marketPrice)
	const min = Number(range.min) > 0 ? Number(range.min) : Number(suggestion.min)
	const max = Number(range.max) > 0 ? Number(range.max) : Number(suggestion.max)
	const lowest = marketPrice * (1 - LARGEST_DISTANCE)
	const highest = marketPrice * (1 + LARGEST_DISTANCE)
	const width = marketPrice * SMALLEST_WIDTH
	const settledMin = clamp(min, lowest, highest - width)

	return createPriceRange(formatPrice(settledMin), formatPrice(clamp(max, settledMin + width, highest)))
}

/** Returns the usable ticks that are closest to the limits of a price range. */
export const getRangeTicks = (range: PriceRange, decimals: PairDecimals, tickSpacing: number): TickRange =>
{
	const lowerTick = getNearestUsableTick(priceToTick(range.min, decimals), tickSpacing)
	const upperTick = getNearestUsableTick(priceToTick(range.max, decimals), tickSpacing)

	return createTickRange(lowerTick, Math.max(upperTick, lowerTick + tickSpacing))
}
