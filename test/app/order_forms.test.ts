import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { UnknownAction } from "@reduxjs/toolkit"
import { ZeroAddress, parseEther, parseUnits } from "ethers"
import { createDeployment, createPool, createPoolId, createRoute, createToken, createTokenPair } from "../../src/app/blockchain/models"
import type { Token } from "../../src/app/blockchain/models"
import * as limits from "../../src/app/forms/limit_form"
import type { LimitForm } from "../../src/app/forms/limit_form"
import { createSendForm, getRecipientObstacle, getSendObstacle, getTransferRequest } from "../../src/app/forms/send_form"

const ETHER = createToken("0x5FbDB2315678afecb367f032d93F642f64180aa3", "Ether", "ETH", 18)
const USDC = createToken("0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0", "USDC", "USDC", 6)
const ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
const FRIEND = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const DEPLOYMENT = createDeployment(31337, 0, [ETHER.address, USDC.address, ...Array.from({ length: 6 }, () => "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9")])
const ROUTE = createRoute([ETHER, USDC], [createPool(createPoolId(createTokenPair(ETHER, USDC), 3000), USDC.address, 1n, 0, 1n)])
const MARKET_PRICE = 5000

/** Returns the limit form after choosing a pair, typing an amount to sell and some further steps. */
const fillLimitForm = (sellToken: Token, buyToken: Token, text: string, steps: UnknownAction[]): LimitForm =>
	[
		limits.tokenChosen({ side: "sell", token: sellToken, dollar: USDC }),
		limits.tokenChosen({ side: "buy", token: buyToken, dollar: USDC }),
		limits.amountTyped({ side: "sell", text }),
		...steps,
	].reduce(limits.limitFormReducer, limits.EMPTY_LIMIT_FORM)

/** Returns the obstacle of a limit form at the market price of 5000 dollars, when some tokens are available. */
const getObstacle = (form: LimitForm, available: bigint): string =>
	limits.getLimitObstacle(form, limits.getOrderRequest(form, limits.getLimitAmounts(form, MARKET_PRICE)), [ROUTE], MARKET_PRICE, available)

describe("limit form", () =>
{
	it("sets the price of the token that is not the dollar, above the market for sales and below it for purchases", () =>
	{
		const sale = fillLimitForm(ETHER, USDC, "1", [limits.marginChosen(5)])
		assert.equal(sale.shownToken, ETHER)
		assert.equal(limits.getPriceUnit(sale), USDC)
		assert.equal(limits.getLimitPriceText(sale, MARKET_PRICE), "5250")

		const purchase = limits.limitFormReducer(sale, limits.tokensSwitched())
		assert.equal(purchase.shownToken, ETHER)
		assert.equal(limits.getLimitPriceText(purchase, MARKET_PRICE), "4750")
		assert.equal(limits.getLimitPriceText(purchase, null), "")
	})

	it("offers prices above the market as long as nothing is chosen", () =>
	{
		assert.equal(limits.getMarginSign(limits.EMPTY_LIMIT_FORM, null), 1)
		assert.equal(limits.getLimitPriceText(limits.EMPTY_LIMIT_FORM, null), "")
	})

	it("calculates the other amount from the price, whichever amount is typed", () =>
	{
		const sale = fillLimitForm(ETHER, USDC, "1.5", [limits.priceTyped("5250.5")])
		const saleAmounts = limits.getLimitAmounts(sale, MARKET_PRICE)
		assert.deepEqual(saleAmounts, { amountIn: parseEther("1.5"), amountOut: parseUnits("7875.75", 6) })
		assert.equal(limits.getLimitText(sale, "buy", saleAmounts), "7875.75")

		const purchase = fillLimitForm(USDC, ETHER, "", [limits.priceTyped("4000"), limits.amountTyped({ side: "buy", text: "0.5" })])
		const purchaseAmounts = limits.getLimitAmounts(purchase, MARKET_PRICE)
		assert.deepEqual(purchaseAmounts, { amountIn: parseUnits("2000", 6), amountOut: parseEther("0.5") })
		assert.equal(limits.getLimitText(purchase, "sell", purchaseAmounts), "2000")
	})

	it("shows the price of the other token without changing the order", () =>
	{
		for (const step of [limits.priceTyped("5250"), limits.marginChosen(5)]) {
			const form = fillLimitForm(ETHER, USDC, "1", [step, limits.priceInverted()])
			assert.equal(limits.getPriceUnit(form), ETHER)
			assert.equal(limits.getLimitPriceText(form, 1 / MARKET_PRICE), "0.000190476190476")
			assert.deepEqual(limits.getLimitAmounts(form, 1 / MARKET_PRICE), { amountIn: parseEther("1"), amountOut: parseUnits("5250", 6) })
			assert.equal(limits.getLimitPriceText(limits.limitFormReducer(form, limits.priceInverted()), MARKET_PRICE), "5250")
		}
	})

	it("returns to the market price when another token is chosen", () =>
	{
		const form = fillLimitForm(ETHER, USDC, "1", [limits.priceTyped("9999")])
		const uniswap = createToken("0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9", "Uniswap", "UNI", 18)
		const nextForm = limits.limitFormReducer(form, limits.tokenChosen({ side: "buy", token: uniswap, dollar: USDC }))

		assert.deepEqual([nextForm.margin, nextForm.priceText, nextForm.shownToken], [0, "", ETHER])
	})

	it("names the first obstacle in the way of an order", () =>
	{
		const oneEther = parseEther("1")
		assert.equal(getObstacle(fillLimitForm(ETHER, USDC, "1", []), oneEther), "")
		assert.equal(getObstacle(fillLimitForm(ETHER, USDC, "1", []), oneEther - 1n), "Insufficient tokens")
		assert.equal(getObstacle(fillLimitForm(ETHER, USDC, "", []), oneEther), "Incomplete fields")
		assert.equal(getObstacle(fillLimitForm(ETHER, USDC, "1", [limits.priceTyped("")]), oneEther), "Incomplete fields")
		assert.equal(getObstacle(fillLimitForm(ETHER, USDC, "1", [limits.priceTyped("4999")]), oneEther), "Price below the market")
		assert.equal(getObstacle(fillLimitForm(USDC, ETHER, "1", [limits.priceTyped("5001")]), oneEther), "Price above the market")
		assert.equal(limits.getLimitObstacle(fillLimitForm(ETHER, USDC, "1", []), null, [], null, oneEther), "Pool not found")
	})

	it("asks for as many seconds as the chosen period has", () =>
	{
		const form = fillLimitForm(ETHER, USDC, "1", [limits.lifetimeChosen("day")])
		const request = limits.getOrderRequest(form, limits.getLimitAmounts(form, MARKET_PRICE))

		assert.ok(request)
		assert.equal(request.lifetime, 86_400)
		assert.equal(request.minAmountOut, parseUnits("5000", 6))
	})
})

describe("send form", () =>
{
	it("accepts addresses with spaces around them and in lower case", () =>
	{
		const request = getTransferRequest(createSendForm(USDC, "12.5", ` ${FRIEND.toLowerCase()} `))

		assert.ok(request)
		assert.equal(request.recipient, FRIEND)
		assert.equal(request.amount, parseUnits("12.5", 6))
	})

	it("refuses recipients that cannot receive anything", () =>
	{
		const texts = ["", FRIEND, "0x1234", FRIEND.replace("C5", "c5"), ZeroAddress, ACCOUNT, USDC.address].map((recipient) => getRecipientObstacle(recipient, ACCOUNT, DEPLOYMENT))

		assert.deepEqual(texts, [
			"",
			"",
			"Invalid address",
			"Invalid address",
			"Invalid address",
			"This is your own address",
			"Tokens would be lost in this contract",
		])
	})

	it("names the first obstacle in the way of a transfer", () =>
	{
		const balance = parseUnits("10", 6)
		assert.equal(getSendObstacle(createSendForm(null, "1", FRIEND), balance, ACCOUNT, DEPLOYMENT), "Incomplete fields")
		assert.equal(getSendObstacle(createSendForm(USDC, "", FRIEND), balance, ACCOUNT, DEPLOYMENT), "Incomplete fields")
		assert.equal(getSendObstacle(createSendForm(USDC, "10.000001", FRIEND), balance, ACCOUNT, DEPLOYMENT), "Insufficient tokens")
		assert.equal(getSendObstacle(createSendForm(USDC, "10", ""), balance, ACCOUNT, DEPLOYMENT), "Incomplete fields")
		assert.equal(getSendObstacle(createSendForm(USDC, "10", "0x12"), balance, ACCOUNT, DEPLOYMENT), "Invalid address")
		assert.equal(getSendObstacle(createSendForm(USDC, "10", FRIEND), balance, ACCOUNT, DEPLOYMENT), "")
	})
})
