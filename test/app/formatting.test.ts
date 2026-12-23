import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther } from "ethers"
import { createToken, createTokenPair } from "../../src/app/blockchain/models"
import {
	formatAmount,
	formatAxisPrice,
	formatBasisPoints,
	formatDollars,
	formatPercent,
	formatPrice,
	formatShortDollars,
	formatTokenAmount,
	invertPrice,
	isDecimalText,
	parseAmount,
	shortenAddress,
	writeAmount,
} from "../../src/app/utils/formatting"
import { matchesPair } from "../../src/app/utils/positions"

const ETHER = createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18)
const DOLLAR = createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 6)
const ETHER_PAIR = createTokenPair(ETHER, DOLLAR)

describe("formatting", () =>
{
	it("shortens amounts without ever rounding them up", () =>
	{
		assert.equal(formatAmount(parseEther("1234.567890999"), 18), "1234.56789")
		assert.equal(formatAmount(parseEther("0.999999999"), 18), "0.999999")
		assert.equal(formatAmount(parseEther("1000000"), 18), "1000000")
		assert.equal(formatAmount(parseEther("0.000000123456"), 18), "0.0000001234")
		assert.equal(formatAmount(1n, 18), "0.000000000000000001")
		assert.equal(formatAmount(0n, 18), "0")
		assert.equal(formatAmount(1_500_000n, 6), "1.5")
		assert.equal(formatTokenAmount(1_500_000n, DOLLAR), "1.5 USDC")
	})

	it("fills in the whole amount without losing a digit", () =>
	{
		assert.equal(writeAmount(parseEther("1234.567890123456789012"), 18), "1234.567890123456789012")
		assert.equal(writeAmount(parseEther("500000"), 18), "500000")
	})

	it("writes prices without exponents", () =>
	{
		assert.equal(formatPrice(4262.3764160010038), "4262.376416")
		assert.equal(formatPrice(0.000205), "0.000205")
		assert.equal(formatPrice(0.00000012345678), "0.000000123457")
		assert.equal(formatPrice(1), "1")
		assert.equal(formatAxisPrice(7429.36), "7429")
		assert.equal(formatAxisPrice(1.23456), "1.235")
	})

	it("turns prices around with twelve digits", () =>
	{
		assert.equal(invertPrice("5000"), "0.0002")
		assert.equal(invertPrice("5250"), "0.000190476190476")
		assert.equal(invertPrice("0.0003"), "3333.33333333")
	})

	it("writes values for the pool table, where nothing is zero", () =>
	{
		assert.deepEqual([0, 0.5, 34_999.996, 999_999.99, 1_234_567, 5_000_000_000].map(formatShortDollars), ["$0", "$0.50", "$35,000.00", "$999,999.99", "$1.23M", "$5.00B"])
		assert.deepEqual([0, 0.004, 12.345, 4562.5].map(formatPercent), ["0%", "<0.01%", "12.35%", "4,562.5%"])
		assert.deepEqual([50, 5, 500].map(formatBasisPoints), ["0.5%", "0.05%", "5%"])
		assert.deepEqual([null, 0, 10_300].map(formatDollars), ["N/A", "$0", "$10,300.00"])
	})

	it("accepts numbers while they are typed and nothing else", () =>
	{
		for (const text of ["", "1", "1.", ".5", "0.123456"]) assert.ok(isDecimalText(text, 6), text)
		for (const text of ["-1", "1e5", "1..2", "0.1234567", "abc", "1 000"]) assert.ok(!isDecimalText(text, 6), text)
		assert.deepEqual(["", "45", "4.", "4.5"].map((text) => isDecimalText(text, 0)), [true, true, false, false])
		assert.equal(parseAmount("1.", 18), parseEther("1"))
		assert.equal(parseAmount(".5", 18), parseEther("0.5"))
		assert.equal(parseAmount(".", 18), 0n)
		assert.equal(parseAmount("0.12345678", 6), 123_456n)
	})

	it("recognises pairs in a search with and without spaces", () =>
	{
		for (const query of ["", "eth", "USDC", "eth/usdc", "ETH / US"]) assert.ok(matchesPair(ETHER_PAIR, query), query)
		assert.ok(!matchesPair(ETHER_PAIR, "uni"))
	})

	it("shortens addresses", () =>
	{
		assert.equal(shortenAddress("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"), "0xf39f...2266")
	})
})
