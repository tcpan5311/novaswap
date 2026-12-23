import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ZeroAddress, parseEther, parseUnits } from "ethers"
import { createMissingPool, createPool, createPoolId, createPosition, createToken, createTokenPair, getPairDecimals } from "../../src/app/blockchain/models"
import type { Pool, Position, Token } from "../../src/app/blockchain/models"
import { createPoolStatistics } from "../../src/app/blockchain/pool_statistics"
import { createTokenAmounts } from "../../src/app/math/liquidity_math"
import { priceToSqrtRatio } from "../../src/app/math/price_math"
import { createTickRange } from "../../src/app/math/tick_math"
import { formatShortAmount } from "../../src/app/utils/formatting"
import { createPoolFilter, filterPools, getDepositPage, getMarketTotals } from "../../src/app/utils/pools"
import { createPortfolio, getExposures, getTotalValue } from "../../src/app/utils/portfolio"
import { getRangePlace, getRangeStatus, isInRange, matchesFilter } from "../../src/app/utils/positions"

const ETHER = createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18)
const DOLLAR = createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 6)
const UNISWAP = createToken("0x0000000000000000000000000000000000000003", "Uniswap", "UNI", 18)
const LONELY = createToken("0x0000000000000000000000000000000000000004", "Lonely", "LON", 18)
const TOKENS = [ETHER, DOLLAR, UNISWAP, LONELY]
const FEE = 3000
const LIQUIDITY = 10n ** 18n
const NO_TICK = 0

/** Creates a pool of two tokens at the price of the first one in the second one. */
const createPricedPool = (token: Token, other: Token, price: string, tick: number): Pool =>
{
	const pair = createTokenPair(token, other)

	return createPool(createPoolId(pair, FEE), `${token.symbol}-${other.symbol}`, priceToSqrtRatio(price, getPairDecimals(pair)), tick, LIQUIDITY)
}

const ETHER_POOL = createPricedPool(ETHER, DOLLAR, "5000", NO_TICK)
const UNISWAP_POOL = createPricedPool(ETHER, UNISWAP, "500", NO_TICK)
const POOLS = [ETHER_POOL, UNISWAP_POOL]

/** Creates a position in the pool of ETH and USDC, whose price is at the given tick. */
const createEtherPosition = (tick: number, amounts: [string, string], fees: [string, string]): Position =>
	createPosition(
		"0",
		{ ...ETHER_POOL, tick },
		createTokenPair(ETHER, DOLLAR),
		createTickRange(-100, 100),
		LIQUIDITY,
		createTokenAmounts(parseEther(amounts[0]), parseUnits(amounts[1], DOLLAR.decimals)),
		createTokenAmounts(parseEther(fees[0]), parseUnits(fees[1], DOLLAR.decimals)),
	)

/** Tells whether two numbers are the same apart from rounding. */
const isClose = (value: number | null, expected: number): boolean =>
	value !== null && Math.abs(value - expected) <= Math.abs(expected) * 1e-9

const BALANCES = {
	[ETHER.address]: parseEther("2"),
	[DOLLAR.address]: parseUnits("1000", DOLLAR.decimals),
	[UNISWAP.address]: parseEther("50"),
	[LONELY.address]: parseEther("7"),
}

describe("portfolio", () =>
{
	it("adds up the wallet, the positions and their fees in dollars", () =>
	{
		const portfolio = createPortfolio(TOKENS, BALANCES, [createEtherPosition(0, ["1", "5000"], ["0.01", "25"])], DOLLAR, POOLS)
		const [ether, dollar, uniswap, lonely] = portfolio.holdings

		assert.ok(isClose(ether.price, 5000) && isClose(ether.value, 10_000))
		assert.deepEqual([dollar.price, dollar.value], [1, 1000])
		assert.ok(isClose(uniswap.price, 10) && isClose(uniswap.value, 500), "UNI has a price by way of ETH")
		assert.deepEqual([lonely.price, lonely.value, lonely.balance], [null, null, parseEther("7")])
		assert.ok(isClose(portfolio.tokenValue, 11_500))
		assert.ok(isClose(portfolio.liquidityValue, 10_000))
		assert.ok(isClose(portfolio.earnings, 75))
		assert.ok(isClose(getTotalValue(portfolio), 21_575))
	})

	it("shows how it is spread over the tokens, wherever they are", () =>
	{
		const portfolio = createPortfolio(TOKENS, BALANCES, [createEtherPosition(0, ["1", "5000"], ["0.01", "25"])], DOLLAR, POOLS)
		const exposures = getExposures(portfolio, DOLLAR, POOLS)

		assert.deepEqual(exposures.map(({ token }) => token.symbol), ["ETH", "USDC", "UNI"])
		assert.ok(isClose(exposures[0].value, 15_050) && isClose(exposures[1].value, 6025) && isClose(exposures[2].value, 500))
		assert.ok(isClose(exposures.reduce((total, { percent }) => total + percent, 0), 100))
	})

	it("is worth nothing when it is empty or when no token has a price", () =>
	{
		const empty = createPortfolio(TOKENS, {}, [], DOLLAR, POOLS)
		assert.equal(getTotalValue(empty), 0)
		assert.deepEqual(getExposures(empty, DOLLAR, POOLS), [])

		const unpriced = createPortfolio([LONELY], BALANCES, [], DOLLAR, [])
		assert.deepEqual([unpriced.holdings[0].value, getTotalValue(unpriced)], [null, 0])
	})

	it("keeps positions whose value is unknown without counting them", () =>
	{
		const pair = createTokenPair(ETHER, LONELY)
		const pool = createPool(createPoolId(pair, FEE), ZeroAddress, priceToSqrtRatio("3", getPairDecimals(pair)), 0, LIQUIDITY)
		const amounts = createTokenAmounts(parseEther("1"), parseEther("3"))
		const position = createPosition("1", pool, pair, createTickRange(-100, 100), LIQUIDITY, amounts, amounts)
		const { liquidityValue, positions } = createPortfolio([ETHER, DOLLAR, LONELY], {}, [position], DOLLAR, [ETHER_POOL])

		assert.deepEqual([positions[0].value, positions[0].earnings, liquidityValue], [null, null, 0])
	})
})

describe("ranges", () =>
{
	it("tell whether a position earns fees", () =>
	{
		const [below, atLower, inside, atUpper] = [-101, -100, 99, 100].map((tick) => createEtherPosition(tick, ["1", "1"], ["0", "0"]))

		assert.deepEqual([below, atLower, inside, atUpper].map(isInRange), [false, true, true, false])
		assert.deepEqual([below, atLower, inside, atUpper].map((position) => matchesFilter(position, "inside")), [false, true, true, false])
		assert.deepEqual([below, atLower, inside, atUpper].map((position) => matchesFilter(position, "outside")), [true, false, false, true])
		assert.ok([below, inside].every((position) => matchesFilter(position, "all")))
		assert.deepEqual([below, atLower, atUpper].map((position) => getRangeStatus(position).label), ["Below Range", "In Range", "Above Range"])
	})

	it("do not matter any more when a position is closed", () =>
	{
		const closed = { ...createEtherPosition(0, ["0", "0"], ["0", "0"]), liquidity: 0n }

		assert.deepEqual(getRangeStatus(closed), { label: "Closed", severity: "secondary" })
		assert.deepEqual([isInRange(closed), matchesFilter(closed, "inside"), matchesFilter(closed, "outside"), matchesFilter(closed, "all")], [false, false, false, true])
	})

	it("place the current price between their limits and keep it on the picture", () =>
	{
		const places = [-100, 0, 100, 5000, -5000].map((tick) => getRangePlace(createEtherPosition(tick, ["1", "1"], ["0", "0"])))

		assert.deepEqual(places.slice(0, 3), [0, 0.5, 1])
		assert.ok(places[3] > 1 && places[3] < 1.5 && places[4] < 0 && places[4] > -0.5)
	})
})

describe("list of pools", () =>
{
	const cheapPool = createPool(createPoolId(createTokenPair(ETHER, DOLLAR), 500), "0xcheap", ETHER_POOL.sqrtRatioX96, 0, LIQUIDITY)
	const statistics = [
		createPoolStatistics(createTokenPair(ETHER, DOLLAR), ETHER_POOL, 100, 5, 20),
		createPoolStatistics(createTokenPair(ETHER, DOLLAR), cheapPool, 50, 1, 30),
		createPoolStatistics(createTokenPair(ETHER, UNISWAP), createMissingPool(createPoolId(createTokenPair(ETHER, UNISWAP), 500)), 0, 0, 0),
	]

	it("shows the pools that match the search, the fee and the switch", () =>
	{
		assert.equal(filterPools(statistics, createPoolFilter("", 0, false)).length, 3)
		assert.equal(filterPools(statistics, createPoolFilter("", 0, true)).length, 2)
		assert.deepEqual(filterPools(statistics, createPoolFilter("", 500, true)).map(({ pool }) => pool), [cheapPool])
		assert.deepEqual(filterPools(statistics, createPoolFilter("eth / uni", 0, false)).map(({ pair }) => pair.token1), [UNISWAP])
		assert.deepEqual(filterPools(statistics, createPoolFilter("uni", 0, true)), [])
	})

	it("adds up what the pools hold and trade", () =>
	{
		assert.deepEqual(getMarketTotals(statistics), { value: 150, volume: 50, poolCount: 2 })
		assert.deepEqual(getMarketTotals([]), { value: 0, volume: 0, poolCount: 0 })
	})

	it("leads to the deposit in a pool, or to its creation when it is missing", () =>
	{
		assert.equal(getDepositPage(statistics[1]), "/positions/create?pool=0xcheap")
		assert.equal(getDepositPage(statistics[2]), `/pools/create?tokens=${ETHER.address},${UNISWAP.address}&fee=500`)
	})
})

describe("short amounts", () =>
{
	it("have few digits and are never rounded up", () =>
	{
		assert.equal(formatShortAmount(parseEther("699974.758123"), ETHER), "699,974.75 ETH")
		assert.equal(formatShortAmount(parseEther("0.19859999"), ETHER), "0.1985 ETH")
		assert.equal(formatShortAmount(parseUnits("1000", 6), DOLLAR), "1,000 USDC")
		assert.equal(formatShortAmount(0n, ETHER), "0 ETH")
	})
})
