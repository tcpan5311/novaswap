import { hasPrice } from "../blockchain/models"
import type { PoolStatistics } from "../blockchain/pool_statistics"
import { matchesPair } from "./positions"

export const ALL_FEES = 0

export interface PoolFilter {
	query: string
	fee: number
	hidesMissing: boolean
}

export interface MarketTotals {
	value: number
	volume: number
	poolCount: number
}

/** Creates the filter of a list of pools, where the fee zero stands for all fees. */
export const createPoolFilter = (query: string, fee: number, hidesMissing: boolean): PoolFilter =>
	({ query, fee, hidesMissing })

/** Returns the pools that the user wants to see. */
export const filterPools = (pools: PoolStatistics[], { fee, hidesMissing, query }: PoolFilter): PoolStatistics[] =>
	pools.filter(({ pair, pool }) =>
		(!hidesMissing || hasPrice(pool)) && (fee === ALL_FEES || pool.id.fee === fee) && matchesPair(pair, query))

/** Returns what all pools hold and trade together, and how many of them exist. */
export const getMarketTotals = (pools: PoolStatistics[]): MarketTotals =>
	({
		value: pools.reduce((total, { value }) => total + value, 0),
		volume: pools.reduce((total, { volume }) => total + volume, 0),
		poolCount: pools.filter(({ pool }) => hasPrice(pool)).length,
	})

/** Returns the address of the page on which the user can add liquidity to a pool, or create the pool as long as nobody has given it a price. */
export const getDepositPage = ({ pool }: PoolStatistics): string =>
	hasPrice(pool)
		? `/positions/create?pool=${pool.address}`
		: `/pools/create?tokens=${pool.id.token0Address},${pool.id.token1Address}&fee=${pool.id.fee}`
