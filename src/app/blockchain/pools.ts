import { getCreate2Address, isError, solidityPackedKeccak256 } from "ethers"
import type { Provider } from "ethers"
import { poolCodeHash } from "../contracts/pool_code_hash.json"
import { sqrtRatioToPrice, tickToPrice } from "../math/price_math"
import type { PairDecimals } from "../math/price_math"
import { getPoolContract } from "./contracts"
import { createMissingPool, createPool, createPoolIds, createPricePoint, hasPrice } from "./models"
import type { Deployment, Pool, PoolId, PricePoint } from "./models"

const HISTORY_POINTS = 10

/** Returns the address that the factory gives to a pool, whether or not it has been created. */
export const getPoolAddress = ({ fee, token0Address, token1Address }: PoolId, { UniswapV3FactoryAddress }: Deployment): string =>
	getCreate2Address(
		UniswapV3FactoryAddress,
		solidityPackedKeccak256(["address", "address", "uint24"], [token0Address, token1Address, fee]),
		poolCodeHash,
	)

/** Loads the state of a pool, or describes it as missing when nobody has created it yet, in which case its address answers with nothing. */
export const loadPool = async (id: PoolId, deployment: Deployment, reader: Provider): Promise<Pool> =>
{
	const address = getPoolAddress(id, deployment)
	const contract = getPoolContract(address, reader)
	try {
		const [slot0, liquidity] = await Promise.all([contract.slot0(), contract.liquidity()])

		return createPool(id, address, slot0.sqrtPriceX96, Number(slot0.tick), liquidity)
	} catch (error) {
		if (isError(error, "BAD_DATA")) return createMissingPool(id)
		throw error
	}
}

/** Loads the pools of all pairs that some tokens can form, in every fee tier. */
export const loadPools = async (tokenAddresses: string[], deployment: Deployment, reader: Provider): Promise<Pool[]> =>
	Promise.all(createPoolIds(tokenAddresses).map((id) => loadPool(id, deployment, reader)))

/** Returns the time of the oldest price observation that a pool still stores. */
const loadOldestObservationTime = async (pool: Pool, reader: Provider): Promise<number> =>
{
	const contract = getPoolContract(pool.address, reader)
	const slot0 = await contract.slot0()
	const nextIndex = (Number(slot0.observationIndex) + 1) % Number(slot0.observationCardinality)
	const [next, first] = await Promise.all([contract.observations(nextIndex), contract.observations(0)])

	return Number(next.initialized ? next.timestamp : first.timestamp)
}

/** Divides two whole numbers and rounds the result down, also when it is negative. */
const divideRoundingDown = (dividend: bigint, divisor: bigint): bigint =>
{
	const quotient = dividend / divisor

	return dividend < 0n && dividend % divisor !== 0n ? quotient - 1n : quotient
}

/** Returns the times that split a period into equal parts, in seconds before its end. */
const splitPeriod = (period: number): number[] =>
	Array.from({ length: HISTORY_POINTS + 1 }, (_, index) => Math.round(period * (HISTORY_POINTS - index) / HISTORY_POINTS))

/** Loads the average price of a pool in equal parts of the latest period, followed by the current price. */
export const loadPriceHistory = async (
	pool: Pool,
	decimals: PairDecimals,
	period: number,
	reader: Provider,
): Promise<PricePoint[]> =>
{
	if (!hasPrice(pool)) return []

	const [block, oldestTime] = await Promise.all([reader.getBlock("latest"), loadOldestObservationTime(pool, reader)])
	if (block === null) return []

	const availablePeriod = Math.min(period, block.timestamp - oldestTime)
	const currentPoint = createPricePoint(block.timestamp, sqrtRatioToPrice(pool.sqrtRatioX96, decimals), availablePeriod)
	if (availablePeriod < HISTORY_POINTS) return [currentPoint]

	const times = splitPeriod(availablePeriod)
	const totals = await getPoolContract(pool.address, reader).observe(times)
	const averages = times.slice(1).map((time, index) =>
		divideRoundingDown(totals[index + 1] - totals[index], BigInt(times[index] - time)))

	return averages
		.map((tick, index) => createPricePoint(block.timestamp - times[index], tickToPrice(Number(tick), decimals), availablePeriod))
		.concat(currentPoint)
}
