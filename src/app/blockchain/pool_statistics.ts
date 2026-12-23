import type { Log, Provider } from "ethers"
import { createTokenAmounts } from "../math/liquidity_math"
import type { TokenAmounts } from "../math/liquidity_math"
import { getTokenContract, poolInterface } from "./contracts"
import { createLogFilter, findBlockSince, loadLogs, loadMoment } from "./history"
import { convertPairAmounts } from "./market_prices"
import { createAllPairs, isSameToken } from "./models"
import type { Deployment, Pool, Token, TokenPair } from "./models"
import { findDirectPools } from "./routes"

const SECONDS_PER_DAY = 86_400
const DAYS_PER_YEAR = 365
const FULL_FEE = 1_000_000
const FULL_PERCENT = 100
const SWAP_TOPICS = poolInterface.encodeFilterTopics("Swap", [])
const NO_AMOUNTS = createTokenAmounts(0n, 0n)

export interface PoolStatistics {
	pair: TokenPair
	pool: Pool
	value: number
	yearlyRate: number
	volume: number
}

interface PoolSwap {
	poolAddress: string
	block: number
	amounts: TokenAmounts
}

interface Market {
	tokens: Token[]
	dollar: Token
	pools: Pool[]
}

/** Creates the statistics of a pool, whose value and volume are in dollars and whose yearly rate is in percent. */
export const createPoolStatistics = (pair: TokenPair, pool: Pool, value: number, yearlyRate: number, volume: number): PoolStatistics =>
	({ pair, pool, value, yearlyRate, volume })

/** Creates the pools from which the dollar prices of tokens are read. */
const createMarket = (tokens: Token[], dollar: Token, pools: Pool[]): Market =>
	({ tokens, dollar, pools })

/** Creates a swap from its entry in the log of a pool, where amounts that left the pool are negative. */
const createPoolSwap = (log: Log): PoolSwap =>
{
	const { amount0, amount1 } = poolInterface.decodeEventLog("Swap", log.data, log.topics)

	return { poolAddress: log.address, block: log.blockNumber, amounts: createTokenAmounts(amount0, amount1) }
}

/** Returns the size of a number without its sign. */
const getMagnitude = (amount: bigint): bigint =>
	amount < 0n ? -amount : amount

/** Returns the tokens that stand for the size of a swap, which are its dollars or else whatever went into the pool. */
const getSwapSize = ({ amount0, amount1 }: TokenAmounts, pair: TokenPair, dollar: Token): TokenAmounts =>
{
	if (isSameToken(pair.token0, dollar)) return createTokenAmounts(getMagnitude(amount0), 0n)
	if (isSameToken(pair.token1, dollar)) return createTokenAmounts(0n, getMagnitude(amount1))

	return amount0 > 0n ? createTokenAmounts(amount0, 0n) : createTokenAmounts(0n, amount1)
}

/** Returns what amounts are worth in dollars, which is zero as long as no pool tells their price. */
const getDollars = (amounts: TokenAmounts, pair: TokenPair, { dollar, pools, tokens }: Market): number =>
{
	const dollars = convertPairAmounts(amounts, pair, dollar, tokens, pools)

	return dollars === null ? 0 : dollars
}

/** Returns the dollars that a pool has traded in the given swaps since a block. */
const getVolume = (swaps: PoolSwap[], pool: Pool, pair: TokenPair, firstBlock: number, market: Market): number =>
{
	const amounts = swaps
		.filter(({ block, poolAddress }) => poolAddress === pool.address && block >= firstBlock)
		.map((swap) => getSwapSize(swap.amounts, pair, market.dollar))
		.reduce((total, size) => createTokenAmounts(total.amount0 + size.amount0, total.amount1 + size.amount1), NO_AMOUNTS)

	return getDollars(amounts, pair, market)
}

/** Loads how much of both tokens a pool holds, which is nothing when nobody has created it yet. */
const loadReserves = async ({ address, exists, id }: Pool, reader: Provider): Promise<TokenAmounts> =>
{
	if (!exists) return NO_AMOUNTS
	const [amount0, amount1] = await Promise.all([id.token0Address, id.token1Address].map((token) => getTokenContract(token, reader).balanceOf(address)))

	return createTokenAmounts(amount0, amount1)
}

/** Returns what a pool earns in a year in percent of its value when every day is like the last one. */
const getYearlyRate = (value: number, dayVolume: number, fee: number): number =>
	value === 0 ? 0 : dayVolume * fee / FULL_FEE * DAYS_PER_YEAR / value * FULL_PERCENT

/** Loads the value, the yearly rate and the volume in a number of days for the given pools of some tokens. */
export const loadPoolStatistics = async (
	days: number,
	tokens: Token[],
	dollar: Token,
	pools: Pool[],
	deployment: Deployment,
	reader: Provider,
): Promise<PoolStatistics[]> =>
{
	const { block: lastBlock, time } = await loadMoment(reader)
	const [reserves, firstBlock, firstBlockOfDay] = await Promise.all([
		Promise.all(pools.map((pool) => loadReserves(pool, reader))),
		...[days, 1].map((length) => findBlockSince(time - length * SECONDS_PER_DAY, deployment.DeploymentBlock, lastBlock, reader)),
	])

	const addresses = pools.filter(({ exists }) => exists).map(({ address }) => address)
	const logs = await loadLogs(createLogFilter(addresses, SWAP_TOPICS), Math.min(firstBlock, firstBlockOfDay), lastBlock, reader)
	const swaps = logs.map(createPoolSwap)
	const market = createMarket(tokens, dollar, pools)

	return createAllPairs(tokens).flatMap((pair) => findDirectPools(pair.token0, pair.token1, pools).map((pool) =>
	{
		const value = getDollars(reserves[pools.indexOf(pool)], pair, market)
		const yearlyRate = getYearlyRate(value, getVolume(swaps, pool, pair, firstBlockOfDay, market), pool.id.fee)

		return createPoolStatistics(pair, pool, value, yearlyRate, getVolume(swaps, pool, pair, firstBlock, market))
	}))
}
