import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { getPairDecimals } from "../../src/app/blockchain/models"
import type { PricePoint } from "../../src/app/blockchain/models"
import { loadPriceHistory } from "../../src/app/blockchain/pools"
import { sqrtRatioToPrice } from "../../src/app/math/price_math"
import { createTickRange } from "../../src/app/math/tick_math"
import { depositEther, loadEtherPool, passTime, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const FEE = 3000
const TEN_MINUTES = 600
const RANGE = createTickRange(81000, 89400)

/** Loads the price history of the ETH and USDC pool. */
const loadHistory = async (protocol: Protocol, period: number): Promise<PricePoint[]> =>
	loadPriceHistory(await loadEtherPool(protocol, FEE), getPairDecimals(protocol.pair), period, protocol.reader)

/** Returns the current price of the ETH and USDC pool. */
const loadPrice = async (protocol: Protocol): Promise<number> =>
	sqrtRatioToPrice((await loadEtherPool(protocol, FEE)).sqrtRatioX96, getPairDecimals(protocol.pair))

describe("price history", () =>
{
	it("shows the price of every minute instead of an average that reaches until now", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "20")
		const startingPrice = await loadPrice(protocol)
		await passTime(protocol, 300)
		await sellTokens(protocol, protocol.session, protocol.ether, protocol.usdc, "4")
		const laterPrice = await loadPrice(protocol)
		await passTime(protocol, 300)

		const history = await loadHistory(protocol, TEN_MINUTES)
		assert.equal(history.length, 11)
		assert.ok(history.slice(0, 4).every((point) => Math.abs(point.price / startingPrice - 1) < 0.0002))
		assert.ok(history.slice(6).every((point) => Math.abs(point.price / laterPrice - 1) < 0.0002))
	}))

	it("shortens the period of a young pool to the time since its first price", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "20")
		assert.equal((await loadHistory(protocol, TEN_MINUTES)).length, 1)

		await passTime(protocol, 120)
		assert.equal((await loadHistory(protocol, TEN_MINUTES)).length, 11)
	}))

	it("is empty for a pool that does not exist", withProtocol(async (protocol) =>
	{
		assert.deepEqual(await loadHistory(protocol, TEN_MINUTES), [])
	}))
})
