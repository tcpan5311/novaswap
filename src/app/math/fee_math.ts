import { createTokenAmounts } from "./liquidity_math"
import type { TokenAmounts } from "./liquidity_math"
import type { TickRange } from "./tick_math"

const Q128 = 2n ** 128n

/** Subtracts two growth counters, which are allowed to wrap around. */
const subtractGrowth = (a: TokenAmounts, b: TokenAmounts): TokenAmounts =>
	createTokenAmounts(BigInt.asUintN(256, a.amount0 - b.amount0), BigInt.asUintN(256, a.amount1 - b.amount1))

/** Returns the fee growth inside a range from the growth in the whole pool and outside both of its ends. */
export const getFeeGrowthInside = (
	tick: number,
	range: TickRange,
	poolGrowth: TokenAmounts,
	lowerGrowth: TokenAmounts,
	upperGrowth: TokenAmounts,
): TokenAmounts =>
{
	if (tick < range.lowerTick) return subtractGrowth(lowerGrowth, upperGrowth)
	if (tick >= range.upperTick) return subtractGrowth(upperGrowth, lowerGrowth)

	return subtractGrowth(subtractGrowth(poolGrowth, lowerGrowth), upperGrowth)
}

/** Returns everything that a position is owed, including the fees earned since its last update. */
export const getUncollectedAmounts = (
	liquidity: bigint,
	growthInside: TokenAmounts,
	growthAtLastUpdate: TokenAmounts,
	owed: TokenAmounts,
): TokenAmounts =>
{
	const growth = subtractGrowth(growthInside, growthAtLastUpdate)

	return createTokenAmounts(
		owed.amount0 + BigInt.asUintN(128, growth.amount0 * liquidity / Q128),
		owed.amount1 + BigInt.asUintN(128, growth.amount1 * liquidity / Q128),
	)
}
