import { formatUnits } from "ethers"
import type { TokenAmounts } from "../math/liquidity_math"
import { sqrtRatioToPrice } from "../math/price_math"
import { createTokenPair, getPairDecimals, hasPrice, isSameToken } from "./models"
import type { Pool, Token, TokenPair } from "./models"
import { findDirectPools } from "./routes"

/** Returns the price of a token in the deepest pool that trades it for another one, or null when there is none. */
const getDirectPrice = (token: Token, unit: Token, pools: Pool[]): number | null =>
{
	const deepestPool = findDirectPools(token, unit, pools)
		.filter(hasPrice)
		.reduce<Pool | null>((deepest, pool) => deepest === null || pool.liquidity > deepest.liquidity ? pool : deepest, null)
	if (deepestPool === null) return null

	const pair = createTokenPair(token, unit)
	const price = sqrtRatioToPrice(deepestPool.sqrtRatioX96, getPairDecimals(pair))

	return isSameToken(pair.token0, token) ? price : 1 / price
}

/** Returns the price of a token that is traded for a third one only, or null when no pool leads there. */
const getIndirectPrice = (token: Token, step: Token, unit: Token, pools: Pool[]): number | null =>
{
	const [firstPrice, secondPrice] = [getDirectPrice(token, step, pools), getDirectPrice(step, unit, pools)]

	return firstPrice === null || secondPrice === null ? null : firstPrice * secondPrice
}

/** Returns what one token costs in another one, if necessary by way of a third token, or null when no pool tells its price. */
export const getTokenPrice = (token: Token, unit: Token, tokens: Token[], pools: Pool[]): number | null =>
{
	if (isSameToken(token, unit)) return 1

	return tokens.reduce((price, step) => price === null ? getIndirectPrice(token, step, unit, pools) : price, getDirectPrice(token, unit, pools))
}

/** Returns what an amount of a token is worth in another one, or null when no pool tells its price. */
export const convertAmount = (amount: bigint, token: Token, unit: Token, tokens: Token[], pools: Pool[]): number | null =>
{
	const price = getTokenPrice(token, unit, tokens, pools)

	return price === null ? null : Number(formatUnits(amount, token.decimals)) * price
}

/** Returns what the amounts of a pair are worth together in another token, or null when a price is unknown. */
export const convertPairAmounts = (amounts: TokenAmounts, pair: TokenPair, unit: Token, tokens: Token[], pools: Pool[]): number | null =>
{
	const value0 = convertAmount(amounts.amount0, pair.token0, unit, tokens, pools)
	const value1 = convertAmount(amounts.amount1, pair.token1, unit, tokens, pools)

	return value0 === null || value1 === null ? null : value0 + value1
}
