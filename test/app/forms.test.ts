import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther, parseUnits } from "ethers"
import { createMissingPool, createPool, createPoolId, createQuote, createRoute, createSwapPart, createToken, createTokenPair } from "../../src/app/blockchain/models"
import type { Route, Token } from "../../src/app/blockchain/models"
import { createDepositForm, createDepositTarget, getDeposit, getDepositObstacle, getDepositText } from "../../src/app/forms/deposit_form"
import * as pairs from "../../src/app/forms/pair_form"
import { getDefaultRange, getRangeTicks, movePrice, settleRange, stepPrice, typePrice } from "../../src/app/forms/price_range"
import * as ranges from "../../src/app/forms/range_form"
import * as swaps from "../../src/app/forms/swap_form"
import type { SwapForm } from "../../src/app/forms/swap_form"
import { createTokenAmounts } from "../../src/app/math/liquidity_math"
import { createPairDecimals, priceToSqrtRatio } from "../../src/app/math/price_math"
import { getFullRange, getSqrtRatioAtTick } from "../../src/app/math/tick_math"

const ETHER = createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18)
const USDC = createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 6)
const UNISWAP = createToken("0x0000000000000000000000000000000000000003", "Uniswap", "UNI", 18)
const PAIR = createTokenPair(ETHER, USDC)
const DECIMALS = createPairDecimals(18, 6)
const RATIO = priceToSqrtRatio("5000", DECIMALS)
const POOL_ID = createPoolId(PAIR, 3000)
const POOL = createPool(POOL_ID, ETHER.address, RATIO, 0, 1n)
const ROUTE = createRoute([ETHER, USDC], [POOL])

/** Returns the swap form after choosing a token on both sides and typing an amount to sell. */
const fillSwapForm = (sellToken: Token, buyToken: Token, text: string): SwapForm =>
	[
		swaps.tokenChosen({ side: "sell", token: sellToken }),
		swaps.tokenChosen({ side: "buy", token: buyToken }),
		swaps.amountTyped({ side: "sell", text }),
	].reduce(swaps.swapFormReducer, swaps.EMPTY_SWAP_FORM)

/** Returns the reason why selling an amount of ETH is not possible with the given routes and balance. */
const getObstacle = (text: string, routes: Route[], hasQuote: boolean, balance: string): string =>
	swaps.getSwapObstacle(
		swaps.getSwapRequest(fillSwapForm(ETHER, USDC, text)),
		routes,
		hasQuote ? createQuote([createSwapPart(ROUTE, 100, parseEther(text), 1n)], 50) : null,
		parseEther(balance),
	)

describe("swap form", () =>
{
	it("reads amounts with the decimals of their token", () =>
	{
		const request = swaps.getSwapRequest(fillSwapForm(USDC, ETHER, "12.5"))
		assert.ok(request)
		assert.equal(request.amount, parseUnits("12.5", 6))
		assert.equal(swaps.getSwapRequest(fillSwapForm(USDC, ETHER, ".")), null)
		assert.equal(swaps.getSwapRequest(fillSwapForm(USDC, ETHER, "0.0000001")), null)
	})

	it("keeps the typed amount with its token when the tokens are switched", () =>
	{
		const switched = swaps.swapFormReducer(fillSwapForm(ETHER, USDC, "1.25"), swaps.tokensSwitched())
		assert.deepEqual(switched, { sellToken: USDC, buyToken: ETHER, side: "buy", text: "1.25" })
	})

	it("never trades a token against itself", () =>
	{
		const form = swaps.swapFormReducer(fillSwapForm(ETHER, USDC, "1"), swaps.tokenChosen({ side: "buy", token: ETHER }))
		assert.equal(form.sellToken, null)
		assert.equal(form.buyToken, ETHER)
	})

	it("names the first obstacle in the way of a swap", () =>
	{
		assert.equal(getObstacle("1", [], false, "9"), "Pool not found")
		assert.equal(getObstacle("", [ROUTE], false, "9"), "Incomplete fields")
		assert.equal(getObstacle("10", [ROUTE], true, "9"), "Insufficient tokens")
		assert.equal(getObstacle("5", [ROUTE], false, "9"), "Insufficient liquidity")
		assert.equal(getObstacle("5", [ROUTE], true, "9"), "")
	})
})

describe("price range", () =>
{
	it("suggests 15 percent around the price, also below one", () =>
	{
		assert.deepEqual(getDefaultRange(5000), { min: "4250", max: "5750" })
		assert.deepEqual(getDefaultRange(0.0002), { min: "0.00017", max: "0.00023" })
	})

	it("stops at 25 percent around the price and before the other limit", () =>
	{
		const range = getDefaultRange(5000)
		assert.equal(movePrice(range, "min", 1, 5000).min, "3750")
		assert.equal(movePrice(range, "min", 9999, 5000).min, "5700")
		assert.equal(movePrice(range, "max", 9999, 5000).max, "6250")
		assert.equal(stepPrice(range, "max", 1, 5000).max, "5807.5")
		assert.equal(stepPrice(range, "min", -1, 5000).min, "4207.5")
	})

	it("repairs typed limits that cannot be used", () =>
	{
		assert.deepEqual(settleRange(typePrice(getDefaultRange(5000), "min", ""), 5000), { min: "4250", max: "5750" })
		assert.deepEqual(settleRange(typePrice(getDefaultRange(5000), "max", "4100"), 5000), { min: "4250", max: "4300" })
	})

	it("always covers at least one step of the fee tier", () =>
	{
		const range = getRangeTicks({ min: "4999", max: "5000" }, DECIMALS, 200)
		assert.equal(range.upperTick - range.lowerTick, 200)
		assert.equal(Math.abs(range.lowerTick % 200), 0)
	})
})

describe("pair form", () =>
{
	it("starts at the price of the pool, or at the typed one when there is none", () =>
	{
		assert.equal(pairs.getStartingRatio(PAIR, POOL, "1"), RATIO)
		assert.equal(pairs.getStartingRatio(PAIR, createMissingPool(POOL_ID), "5000"), RATIO)
		assert.equal(pairs.getStartingRatio(PAIR, createMissingPool(POOL_ID), ""), 0n)
		assert.equal(pairs.getStartingRatio(PAIR, null, "5000"), 0n)
	})

	it("forgets the typed price when another token is chosen", () =>
	{
		const form = [
			pairs.tokenChosen({ slot: "first", token: ETHER }),
			pairs.tokenChosen({ slot: "second", token: USDC }),
			pairs.feeChosen(500),
			pairs.startingPriceTyped("5000"),
		].reduce(pairs.pairFormReducer, pairs.EMPTY_PAIR_FORM)
		assert.deepEqual(form, { firstToken: ETHER, secondToken: USDC, fee: 500, startingPrice: "5000" })

		const changedForm = pairs.pairFormReducer(form, pairs.tokenChosen({ slot: "second", token: UNISWAP }))
		assert.deepEqual(changedForm, { firstToken: ETHER, secondToken: UNISWAP, fee: 500, startingPrice: "" })
	})

	it("begins with whatever a link says about the pool and leaves everything else empty", () =>
	{
		const tokens = [ETHER, USDC, UNISWAP]
		assert.deepEqual(pairs.readPairForm(`${UNISWAP.address},${ETHER.address}`, "3000", tokens), { firstToken: UNISWAP, secondToken: ETHER, fee: 3000, startingPrice: "" })
		assert.deepEqual(pairs.readPairForm("null", "null", tokens), pairs.EMPTY_PAIR_FORM)
		assert.deepEqual(pairs.readPairForm(`${USDC.address},${USDC.address}`, "1234", tokens), { ...pairs.EMPTY_PAIR_FORM, firstToken: USDC })
		assert.deepEqual(pairs.readPairForm(`nothing,${USDC.address}`, "100", tokens), { ...pairs.EMPTY_PAIR_FORM, secondToken: USDC, fee: 100 })
	})
})

describe("range form", () =>
{
	it("deposits into the full range or into the ticks closest to a custom one", () =>
	{
		const form = ranges.openRangeForm(5000)
		assert.deepEqual(ranges.getFormTarget(form, PAIR, 3000, RATIO).range, getFullRange(60))

		const custom = ranges.rangeFormReducer(form, ranges.rangeTypeChosen("custom_range"))
		assert.deepEqual(ranges.getFormTarget(custom, PAIR, 3000, RATIO).range, getRangeTicks({ min: "4250", max: "5750" }, DECIMALS, 60))
	})
})

describe("deposit form", () =>
{
	it("fills in the other amount and compares both with the balances", () =>
	{
		const target = createDepositTarget(PAIR, 3000, getFullRange(60), RATIO)
		const form = createDepositForm("token0", "2")
		const deposit = getDeposit(form, target)
		const balances = { [ETHER.address]: parseEther("2"), [USDC.address]: parseUnits("9000", 6) }

		assert.equal(getDepositText(form, target, deposit, "token0"), "2")
		assert.equal(getDepositText(form, target, deposit, "token1"), "10000")
		assert.equal(getDepositObstacle(target, deposit, balances), "Insufficient tokens")
		assert.equal(getDepositObstacle(target, deposit, { ...balances, [USDC.address]: parseUnits("10001", 6) }), "")
		assert.equal(getDepositObstacle(target, createTokenAmounts(0n, 0n), balances), "Incomplete fields")
	})

	it("accepts a deposit of a single token outside of the range", () =>
	{
		const pair = createTokenPair(ETHER, UNISWAP)
		const target = createDepositTarget(pair, 3000, { lowerTick: 60, upperTick: 120 }, getSqrtRatioAtTick(0))
		const deposit = getDeposit(createDepositForm("token0", "1"), target)

		assert.equal(deposit.amount1, 0n)
		assert.equal(getDepositObstacle(target, deposit, { [ETHER.address]: parseEther("1") }), "")
	})
})
