import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther, parseUnits } from "ethers"
import { convertAmount, convertPairAmounts, getTokenPrice } from "../../src/app/blockchain/market_prices"
import { createMissingPool, createPool, createPoolId, createToken, createTokenPair, getPairDecimals } from "../../src/app/blockchain/models"
import type { Pool, Token } from "../../src/app/blockchain/models"
import { createTokenAmounts } from "../../src/app/math/liquidity_math"
import { priceToSqrtRatio } from "../../src/app/math/price_math"

const ETHER = createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18)
const DOLLAR = createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 6)
const UNISWAP = createToken("0x0000000000000000000000000000000000000003", "Uniswap", "UNI", 18)
const TOKENS = [ETHER, DOLLAR, UNISWAP]

/** Creates a pool in which the first token of the pair has the given price. */
const createPricedPool = (tokenA: Token, tokenB: Token, fee: number, price: string, liquidity: bigint): Pool =>
{
	const pair = createTokenPair(tokenA, tokenB)

	return createPool(createPoolId(pair, fee), tokenA.address, priceToSqrtRatio(price, getPairDecimals(pair)), 0, liquidity)
}

describe("market prices", () =>
{
	const pools = [
		createPricedPool(ETHER, DOLLAR, 500, "9000", 1n),
		createPricedPool(ETHER, DOLLAR, 3000, "5000", 1000n),
		createPricedPool(DOLLAR, UNISWAP, 3000, "0.1", 1n),
		createMissingPool(createPoolId(createTokenPair(ETHER, UNISWAP), 3000)),
	]

	it("come from the deepest pool of a pair, whichever token comes first", () =>
	{
		const amounts = createTokenAmounts(parseEther("2"), parseEther("30"))

		assert.equal(getTokenPrice(ETHER, DOLLAR, TOKENS, pools), 5000)
		assert.equal(Math.round(Number(convertAmount(parseUnits("5000", 6), DOLLAR, ETHER, TOKENS, pools)) * 1e9), 1e9)
		assert.equal(Math.round(Number(convertPairAmounts(amounts, createTokenPair(ETHER, UNISWAP), DOLLAR, TOKENS, pools)) * 1e6), 10_300e6)
	})

	it("take the way over a third token when no pool trades the pair", () =>
	{
		assert.equal(Math.round(Number(getTokenPrice(ETHER, UNISWAP, TOKENS, pools))), 500)
		assert.equal(Math.round(Number(getTokenPrice(UNISWAP, ETHER, TOKENS, pools)) * 1e9), 2_000_000)
	})

	it("are unknown when no pool leads there", () =>
	{
		assert.equal(getTokenPrice(UNISWAP, DOLLAR, TOKENS, pools.slice(0, 2)), null)
		assert.equal(convertPairAmounts(createTokenAmounts(1n, 1n), createTokenPair(ETHER, UNISWAP), DOLLAR, TOKENS, []), null)
		assert.equal(getTokenPrice(DOLLAR, DOLLAR, TOKENS, []), 1)
	})
})
