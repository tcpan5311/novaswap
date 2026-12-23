import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { toBeHex } from "ethers"
import { createPool, createPoolId, createRoute, createSwapPart, createToken, createTokenPair } from "../../src/app/blockchain/models"
import type { Pool, Route, Token } from "../../src/app/blockchain/models"
import { encodeRoute, findRoutes, haveCommonPool } from "../../src/app/blockchain/routes"
import { createOffer, findBestSplit } from "../../src/app/blockchain/swap_split"
import type { Offer } from "../../src/app/blockchain/swap_split"
import { formatRoute } from "../../src/app/utils/routes"

const [ETHER, USDC, UNISWAP, DAI] = ["ETH", "USDC", "UNI", "DAI"].map((symbol, index) => createToken(toBeHex(index + 1, 20), symbol, symbol, 18))
const TOKENS = [ETHER, USDC, UNISWAP, DAI]
const SHARES = Array.from({ length: 20 }, (_, index) => (index + 1) * 5)

/** Creates a pool with an address that follows from its number. */
const createTestPool = (number: number, tokenA: Token, tokenB: Token, fee: number): Pool =>
	createPool(createPoolId(createTokenPair(tokenA, tokenB), fee), toBeHex(1000 + number, 20), 2n ** 96n, 0, 1n)

/** Creates a direct route through a pool of its own. */
const createTestRoute = (number: number): Route =>
	createRoute([ETHER, USDC], [createTestPool(number, ETHER, USDC, 3000)])

/** Creates the offers of a route for all shares of 100 tokens, where a deeper pool loses less of its price, and every part costs a network fee. */
const createOffers = (route: Route, depth: bigint, cost: bigint): Offer[] =>
	SHARES.map((share) =>
	{
		const amountOut = depth * BigInt(share) * 10n ** 9n / (depth + BigInt(share))

		return createOffer(createSwapPart(route, share, BigInt(share), amountOut), amountOut - cost)
	})

/** Returns what the offers of a split are worth together. */
const getValue = (offers: Offer[]): bigint =>
	offers.reduce((total, { value }) => total + value, 0n)

/** Returns the shares of a split. */
const getShares = (offers: Offer[]): number[] =>
	offers.map(({ part }) => part.percent)

describe("routes", () =>
{
	it("lead through up to three pools and visit no token twice, the shortest ones first", () =>
	{
		const pools = [
			createTestPool(1, UNISWAP, USDC, 3000),
			createTestPool(2, ETHER, USDC, 500),
			createTestPool(3, ETHER, USDC, 3000),
			createTestPool(4, ETHER, UNISWAP, 10000),
			createTestPool(5, UNISWAP, DAI, 500),
			createTestPool(6, DAI, USDC, 100),
		]

		assert.deepEqual(findRoutes(ETHER, USDC, TOKENS, pools).map(formatRoute), [
			"ETH → 0.05% → USDC",
			"ETH → 0.3% → USDC",
			"ETH → 1% → UNI → 0.3% → USDC",
			"ETH → 1% → UNI → 0.05% → DAI → 0.01% → USDC",
		])
		assert.equal(findRoutes(ETHER, DAI, TOKENS, pools).length, 6)
		assert.deepEqual(findRoutes(ETHER, DAI, TOKENS, pools.slice(0, 4)), [])
	})

	it("are written in the direction of the trade", () =>
	{
		const pools = [createTestPool(1, ETHER, UNISWAP, 3000), createTestPool(2, UNISWAP, USDC, 500)]
		const [route] = findRoutes(USDC, ETHER, TOKENS, pools)
		const [usdc, uniswap, ether] = [USDC, UNISWAP, ETHER].map(({ address }) => address.slice(2))

		assert.equal(encodeRoute(route), `0x${usdc}0001f4${uniswap}000bb8${ether}`)
	})

	it("know whether they would disturb each other", () =>
	{
		const [shared, first, second] = [createTestPool(1, ETHER, UNISWAP, 500), createTestPool(2, UNISWAP, USDC, 500), createTestPool(3, UNISWAP, USDC, 3000)]
		const routes = findRoutes(ETHER, USDC, TOKENS, [shared, first, second])

		assert.equal(haveCommonPool(routes[0], routes[1]), true)
		assert.equal(haveCommonPool(createTestRoute(1), createTestRoute(2)), false)
	})
})

describe("splits", () =>
{
	it("are the best of all combinations of two pools", () =>
	{
		const [first, second] = [createOffers(createTestRoute(1), 300n, 0n), createOffers(createTestRoute(2), 100n, 0n)]
		const best = findBestSplit([...first, ...second])
		const combinations = SHARES.slice(0, -1).map((share, index) => first[index].value + second[SHARES.length - 2 - index].value)

		assert.equal(getValue(best), combinations.reduce((largest, value) => value > largest ? value : largest))
		assert.deepEqual(getShares(best), [75, 25])
	})

	it("use as many routes as there are good ones", () =>
	{
		const offers = [1, 2, 3, 4].flatMap((number) => createOffers(createTestRoute(number), 100n, 0n))

		assert.deepEqual(getShares(findBestSplit(offers)), [25, 25, 25, 25])
	})

	it("stay away from routes whose network fee is higher than their gain", () =>
	{
		const offers = [1, 2].flatMap((number) => createOffers(createTestRoute(number), 100n, 20n * 10n ** 9n))

		assert.deepEqual(getShares(findBestSplit(offers)), [100])
	})

	it("never lead two parts through the same pool", () =>
	{
		const pools = [createTestPool(1, ETHER, UNISWAP, 500), createTestPool(2, UNISWAP, USDC, 500), createTestPool(3, UNISWAP, USDC, 3000)]
		const offers = findRoutes(ETHER, USDC, TOKENS, pools).flatMap((route) => createOffers(route, 100n, 0n))

		assert.deepEqual(getShares(findBestSplit(offers)), [100])
	})

	it("cover the whole amount also when no single route can", () =>
	{
		const offers = [1, 2].flatMap((number) => createOffers(createTestRoute(number), 100n, 0n)).filter(({ part }) => part.percent <= 60)

		assert.deepEqual(getShares(findBestSplit(offers)), [50, 50])
		assert.deepEqual(findBestSplit(offers.filter(({ part }) => part.percent <= 40)), [])
		assert.deepEqual(findBestSplit([]), [])
	})
})
