import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther, parseUnits } from "ethers"
import { createTokenAmounts, getAmountsForLiquidity, getDepositAmounts, getLiquidityForAmounts, getMinimumAmounts, isTokenNeeded } from "../../src/app/math/liquidity_math"
import { createPairDecimals, priceToSqrtRatio, priceToTick, sqrtRatioToPrice, tickToPrice } from "../../src/app/math/price_math"
import { MAX_SQRT_RATIO, MAX_TICK, MIN_SQRT_RATIO, MIN_TICK, createTickRange, getFullRange, getNearestUsableTick, getSqrtRatioAtTick, getTickAtSqrtRatio } from "../../src/app/math/tick_math"

const SAME_DECIMALS = createPairDecimals(18, 18)
const MIXED_DECIMALS = createPairDecimals(18, 6)
const ONE_PERCENT = 100

/** Checks that a number is as close to another one as the given share of it. */
const assertClose = (actual: number, expected: number, share: number): void =>
	assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * share, `${actual} is not close to ${expected}`)

describe("calculations", () =>
{
	it("give the prices of ticks that the pool contract uses", () =>
	{
		assert.equal(getSqrtRatioAtTick(0), 2n ** 96n)
		assert.equal(getSqrtRatioAtTick(1), 79232123823359799118286999568n)
		assert.equal(getSqrtRatioAtTick(-1), 79224201403219477170569942574n)
		assert.equal(getSqrtRatioAtTick(50), 79426470787362580746886972461n)
		assert.equal(getSqrtRatioAtTick(MIN_TICK), MIN_SQRT_RATIO)
		assert.equal(getSqrtRatioAtTick(MAX_TICK), MAX_SQRT_RATIO)
	})

	it("find the tick below every price", () =>
	{
		for (const tick of [MIN_TICK, -191_149, -1, 0, 1, 85_176, MAX_TICK - 1]) {
			assert.equal(getTickAtSqrtRatio(getSqrtRatioAtTick(tick)), tick)
			assert.equal(getTickAtSqrtRatio(getSqrtRatioAtTick(tick + 1) - 1n), tick)
		}
	})

	it("convert prices for tokens with 18 and with 6 decimals", () =>
	{
		assert.equal(sqrtRatioToPrice(priceToSqrtRatio("5000", SAME_DECIMALS), SAME_DECIMALS), 5000)
		assert.equal(priceToTick("5000", SAME_DECIMALS), Math.floor(Math.log(5000) / Math.log(1.0001)))
		assert.equal(priceToTick("5000", MIXED_DECIMALS), Math.floor(Math.log(5000e-12) / Math.log(1.0001)))
		assertClose(sqrtRatioToPrice(priceToSqrtRatio("5000.25", MIXED_DECIMALS), MIXED_DECIMALS), 5000.25, 1e-12)
		assertClose(tickToPrice(priceToTick("0.000205", SAME_DECIMALS), SAME_DECIMALS), 0.000205, 1e-4)
	})

	it("use only ticks that a fee tier supports", () =>
	{
		assert.equal(getNearestUsableTick(85_176, 60), 85_200)
		assert.equal(getNearestUsableTick(-31, 60), -60)
		assert.deepEqual(getFullRange(60), createTickRange(-887_220, 887_220))
		assert.deepEqual(getFullRange(1), createTickRange(MIN_TICK, MAX_TICK))
	})

	it("complete a deposit with the matching amount of the other token", () =>
	{
		const ratio = priceToSqrtRatio("5000", MIXED_DECIMALS)
		const range = getFullRange(60)

		const byEther = getDepositAmounts(ratio, range, "token0", parseEther("2"))
		assert.equal(byEther.amount0, parseEther("2"))
		assertClose(Number(byEther.amount1), Number(parseUnits("10000", 6)), 1e-6)

		const byUsdc = getDepositAmounts(ratio, range, "token1", parseUnits("10000", 6))
		assertClose(Number(byUsdc.amount0), Number(parseEther("2")), 1e-6)
	})

	it("ask for one token only when the price lies outside of the range", () =>
	{
		const range = createTickRange(60, 120)
		const below = getSqrtRatioAtTick(0)
		const above = getSqrtRatioAtTick(180)

		assert.deepEqual([isTokenNeeded(below, range, "token0"), isTokenNeeded(below, range, "token1")], [true, false])
		assert.deepEqual([isTokenNeeded(above, range, "token0"), isTokenNeeded(above, range, "token1")], [false, true])
		assert.deepEqual(getDepositAmounts(below, range, "token0", 1000n), createTokenAmounts(1000n, 0n))
		assert.deepEqual(getDepositAmounts(below, range, "token1", 1000n), createTokenAmounts(0n, 0n))
	})

	it("return the deposited amounts when the liquidity is converted back", () =>
	{
		const ratio = priceToSqrtRatio("5000", SAME_DECIMALS)
		const range = createTickRange(83_580, 86_580)
		const deposit = getDepositAmounts(ratio, range, "token0", parseEther("1"))
		const withdrawal = getAmountsForLiquidity(ratio, range, getLiquidityForAmounts(ratio, range, deposit), false)

		assert.ok(withdrawal.amount0 <= deposit.amount0 && deposit.amount0 - withdrawal.amount0 < 10n)
		assert.ok(withdrawal.amount1 <= deposit.amount1 && deposit.amount1 - withdrawal.amount1 < 100_000n)
	})

	it("lower the minimum of a deposit by no more than the price may move", () =>
	{
		const ratio = priceToSqrtRatio("5000", SAME_DECIMALS)
		const range = getFullRange(60)
		const deposit = getDepositAmounts(ratio, range, "token0", parseEther("1"))
		const minimum = getMinimumAmounts(ratio, range, getLiquidityForAmounts(ratio, range, deposit), ONE_PERCENT)

		assertClose(Number(minimum.amount0), Number(deposit.amount0) / Math.sqrt(1.01), 1e-6)
		assertClose(Number(minimum.amount1), Number(deposit.amount1) * Math.sqrt(0.99), 1e-6)
	})
})
