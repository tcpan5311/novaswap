import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { formatEther, parseEther } from "ethers"
import { getTokenContract } from "../../src/app/blockchain/contracts"
import { createPoolId, createTokenPair, getPairDecimals, getTokenAddresses } from "../../src/app/blockchain/models"
import type { Token } from "../../src/app/blockchain/models"
import { loadPoolStatistics } from "../../src/app/blockchain/pool_statistics"
import type { PoolStatistics } from "../../src/app/blockchain/pool_statistics"
import { loadPool, loadPools } from "../../src/app/blockchain/pools"
import { sqrtRatioToPrice } from "../../src/app/math/price_math"
import { openPool, passTime, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const DAY = 86_400

/** Loads the statistics of all pools for a number of days. */
const loadStatistics = async ({ deployment, reader, tokens, usdc }: Protocol, days: number): Promise<PoolStatistics[]> =>
	loadPoolStatistics(days, tokens, usdc, await loadPools(getTokenAddresses(deployment), deployment, reader), deployment, reader)

/** Loads the statistics of one pool for a number of days. */
const loadStatisticsOf = async (protocol: Protocol, tokenA: Token, tokenB: Token, fee: number, days: number): Promise<PoolStatistics> =>
{
	const { token0, token1 } = createTokenPair(tokenA, tokenB)
	const [match] = (await loadStatistics(protocol, days)).filter(({ pair, pool }) =>
		pair.token0.address === token0.address && pair.token1.address === token1.address && pool.id.fee === fee)

	return match
}

/** Checks that a number is the expected one except for rounding. */
const assertClose = (actual: number, expected: number): void =>
	assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * 1e-9, `${actual} is not ${expected}`)

describe("pool statistics", () =>
{
	it("are zero for every pool that nobody has created yet", withProtocol(async (protocol) =>
	{
		const statistics = await loadStatistics(protocol, 1)

		assert.equal(statistics.length, 12)
		assert.ok(statistics.every(({ value, volume, yearlyRate }) => value === 0 && volume === 0 && yearlyRate === 0))
	}))

	it("show what a pool holds, trades and earns", withProtocol(async (protocol) =>
	{
		const { deployment, ether, reader, session, usdc } = protocol
		await openPool(protocol, ether, usdc, 3000, 5000, "30")
		const { value: startingValue, volume: startingVolume } = await loadStatisticsOf(protocol, ether, usdc, 3000, 1)
		assertClose(startingValue, 300_000)
		assert.equal(startingVolume, 0)

		const { amountOut } = await sellTokens(protocol, session, ether, usdc, "2")
		const { value, volume, yearlyRate } = await loadStatisticsOf(protocol, ether, usdc, 3000, 1)
		const pool = await loadPool(createPoolId(protocol.pair, 3000), deployment, reader)
		const reserves = await Promise.all([ether, usdc].map(({ address }) => getTokenContract(address, reader).balanceOf(pool.address)))
		const price = sqrtRatioToPrice(pool.sqrtRatioX96, getPairDecimals(protocol.pair))
		const etherPrice = protocol.pair.token0 === ether ? price : 1 / price

		assertClose(volume, Number(formatEther(amountOut)))
		assertClose(value, Number(formatEther(reserves[0])) * etherPrice + Number(formatEther(reserves[1])))
		assertClose(yearlyRate, volume * 0.003 * 365 / value * 100)
	}))

	it("count the trades of the chosen number of days", withProtocol(async (protocol) =>
	{
		const { ether, session, usdc } = protocol
		await openPool(protocol, ether, usdc, 500, 5000, "30")
		const first = await sellTokens(protocol, session, ether, usdc, "1")
		await passTime(protocol, 5 * DAY)
		const second = await sellTokens(protocol, session, usdc, ether, "1000")
		await passTime(protocol, 2 * DAY)

		const [day, threeDays, week, year] = await Promise.all([1, 3, 8, 365].map((days) => loadStatisticsOf(protocol, ether, usdc, 500, days)))
		assert.deepEqual([day.volume, day.yearlyRate, week.yearlyRate], [0, 0, 0])
		assertClose(threeDays.volume, Number(formatEther(second.amountIn)))
		assertClose(week.volume, Number(formatEther(first.amountOut + second.amountIn)))
		assertClose(year.volume, week.volume)
	}))

	it("value pools without dollars by way of the other pools", withProtocol(async (protocol) =>
	{
		const { ether, session, uniswap, usdc } = protocol
		await openPool(protocol, ether, uniswap, 10000, 500, "10")
		assert.equal((await loadStatisticsOf(protocol, ether, uniswap, 10000, 1)).value, 0)

		await openPool(protocol, ether, usdc, 3000, 5000, "1")
		assertClose((await loadStatisticsOf(protocol, ether, uniswap, 10000, 1)).value, 100_000)

		await getTokenContract(ether.address, session.signer).balanceOf(session.account)
		const { amountIn } = await sellTokens(protocol, session, uniswap, ether, "10")
		assert.equal(amountIn, parseEther("10"))
		const { volume } = await loadStatisticsOf(protocol, ether, uniswap, 10000, 1)
		assert.ok(volume > 99 && volume < 101, String(volume))
	}))
})
