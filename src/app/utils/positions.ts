import { getTickSpacing } from "../blockchain/fee_tiers"
import { getPairDecimals } from "../blockchain/models"
import type { Position, TokenPair } from "../blockchain/models"
import { isEmptyPosition } from "../blockchain/positions"
import type { TokenAmounts } from "../math/liquidity_math"
import { sqrtRatioToPrice, tickToPrice } from "../math/price_math"
import { getFullRange } from "../math/tick_math"
import { formatPrice, formatTokenAmount } from "./formatting"

const FARTHEST_PLACE = 0.45

export interface RangeStatus {
	label: string
	severity: "success" | "danger" | "secondary"
}

type RangeState = "inside" | "below" | "above" | "closed"

export type RangeFilter = "all" | "inside" | "outside"

export interface PriceTexts {
	current: string
	min: string
	max: string
}

const RANGE_STATUSES: Record<RangeState, RangeStatus> = {
	inside: { label: "In Range", severity: "success" },
	below: { label: "Below Range", severity: "danger" },
	above: { label: "Above Range", severity: "danger" },
	closed: { label: "Closed", severity: "secondary" },
}

/** Returns where the current price lies compared with the range of a position, which does not matter any more when the position is empty. */
const getRangeState = (position: Position): RangeState =>
{
	const { pool, range } = position
	if (isEmptyPosition(position)) return "closed"
	if (pool.tick < range.lowerTick) return "below"

	return pool.tick >= range.upperTick ? "above" : "inside"
}

/** Describes how the current price relates to the range of a position. */
export const getRangeStatus = (position: Position): RangeStatus =>
	RANGE_STATUSES[getRangeState(position)]

/** Tells whether the current price lies within the range of a position, so that the position earns fees. */
export const isInRange = (position: Position): boolean =>
	getRangeState(position) === "inside"

/** Returns where the current price lies in a range, from zero at its lower limit to one at its upper limit and no farther than half a range beyond them. */
export const getRangePlace = ({ pool, range }: Position): number =>
{
	const place = (pool.tick - range.lowerTick) / (range.upperTick - range.lowerTick)

	return Math.min(Math.max(place, -FARTHEST_PLACE), 1 + FARTHEST_PLACE)
}

/** Tells whether a position belongs to the ones that the user wants to see, where closed ones are neither in range nor out of range. */
export const matchesFilter = (position: Position, filter: RangeFilter): boolean =>
{
	const state = getRangeState(position)
	if (filter === "inside") return state === "inside"

	return filter === "all" || state === "below" || state === "above"
}

/** Writes the prices of a position, where a range without a limit reaches from zero to infinity. */
export const getPriceTexts = ({ pair, pool, range }: Position): PriceTexts =>
{
	const decimals = getPairDecimals(pair)
	const limits = getFullRange(getTickSpacing(pool.id.fee))

	return {
		current: formatPrice(sqrtRatioToPrice(pool.sqrtRatioX96, decimals)),
		min: range.lowerTick <= limits.lowerTick ? "0" : formatPrice(tickToPrice(range.lowerTick, decimals)),
		max: range.upperTick >= limits.upperTick ? "∞" : formatPrice(tickToPrice(range.upperTick, decimals)),
	}
}

/** Writes the amounts of both tokens of a pair with their symbols. */
export const formatPairAmounts = ({ amount0, amount1 }: TokenAmounts, { token0, token1 }: TokenPair): string =>
	`${formatTokenAmount(amount0, token0)} / ${formatTokenAmount(amount1, token1)}`

/** Tells whether the symbols of a pair contain a search text, written with or without spaces. */
export const matchesPair = ({ token0, token1 }: TokenPair, query: string): boolean =>
	`${token0.symbol}/${token1.symbol}`.toLowerCase().includes(query.replace(/\s/g, "").toLowerCase())
