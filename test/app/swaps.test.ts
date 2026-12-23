import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther } from "ethers"
import { getManagerContract } from "../../src/app/blockchain/contracts"
import { describeError } from "../../src/app/blockchain/errors"
import { createQuote, createSwapPart, getTokenAddresses } from "../../src/app/blockchain/models"
import type { Quote, Token } from "../../src/app/blockchain/models"
import { createCall, createSession, loadCurrentTime } from "../../src/app/blockchain/session"
import { createSwapRequest, executeSwap, getSwapLimit } from "../../src/app/blockchain/swaps"
import type { SwapRequest } from "../../src/app/blockchain/swaps"
import { loadBalances } from "../../src/app/blockchain/tokens"
import { confirmTransaction } from "../../src/app/blockchain/transactions"
import { createTickRange } from "../../src/app/math/tick_math"
import { formatRoute } from "../../src/app/utils/routes"
import { depositEther, loadQuote, openPool, refuseBatches, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const SLIPPAGE = 100
const RANGE = createTickRange(83400, 87000)

/** Asks for the best price of a swap that the pools are able to serve. */
const requireQuote = async (protocol: Protocol, request: SwapRequest): Promise<Quote> =>
{
	const quote = await loadQuote(protocol, request)
	assert.ok(quote)

	return quote
}

/** Runs a swap and returns how much the first user holds of every token more than before. */
const swapAndCompare = async (protocol: Protocol, request: SwapRequest, quote: Quote): Promise<(token: Token) => bigint> =>
{
	const { deployment, reader, session } = protocol
	const before = await loadBalances(getTokenAddresses(deployment), session.account, reader)
	await executeSwap(session, request, quote, SLIPPAGE)
	const after = await loadBalances(getTokenAddresses(deployment), session.account, reader)

	return ({ address }) => after[address] - before[address]
}

/** Writes the routes of a quote with their shares. */
const describeQuote = (quote: Quote): string[] =>
	quote.parts.map(({ percent, route }) => `${percent}% ${formatRoute(route)}`)

describe("swaps", () =>
{
	it("sell an exact amount for the quoted price", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 3000, RANGE, "50")
		const request = createSwapRequest(protocol.ether, protocol.usdc, "sell", parseEther("1.25"))
		const quote = await requireQuote(protocol, request)
		const getChange = await swapAndCompare(protocol, request, quote)

		assert.equal(getChange(protocol.ether), -parseEther("1.25"))
		assert.equal(getChange(protocol.usdc), quote.amountOut)
	}))

	it("buy an exact amount for the quoted cost", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 3000, RANGE, "50")
		const request = createSwapRequest(protocol.usdc, protocol.ether, "buy", parseEther("0.5"))
		const quote = await requireQuote(protocol, request)
		const getChange = await swapAndCompare(protocol, request, quote)

		assert.equal(getChange(protocol.ether), parseEther("0.5"))
		assert.equal(getChange(protocol.usdc), -quote.amountIn)
	}))

	it("use whichever fee tier gives the best price", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 10000, RANGE, "50")
		const sale = createSwapRequest(protocol.ether, protocol.usdc, "sell", parseEther("1"))
		assert.deepEqual(describeQuote(await requireQuote(protocol, sale)), ["100% ETH → 1% → USDC"])

		await depositEther(protocol, protocol.session, 500, RANGE, "50")
		assert.deepEqual(describeQuote(await requireQuote(protocol, sale)), ["100% ETH → 0.05% → USDC"])
		const purchase = createSwapRequest(protocol.ether, protocol.usdc, "buy", parseEther("100"))
		assert.deepEqual(describeQuote(await requireQuote(protocol, purchase)), ["100% ETH → 0.05% → USDC"])
	}))

	it("lead through a third token when no pool trades the pair, in both directions", withProtocol(async (protocol) =>
	{
		const { ether, uniswap, usdc } = protocol
		await openPool(protocol, uniswap, ether, 3000, 0.002, "20000")
		await openPool(protocol, uniswap, usdc, 500, 10, "20000")

		const sale = createSwapRequest(ether, usdc, "sell", parseEther("1"))
		const saleQuote = await requireQuote(protocol, sale)
		assert.deepEqual(describeQuote(saleQuote), ["100% ETH → 0.3% → UNI → 0.05% → USDC"])
		const getChangeOfSale = await swapAndCompare(protocol, sale, saleQuote)
		assert.deepEqual([ether, usdc, uniswap].map(getChangeOfSale), [-parseEther("1"), saleQuote.amountOut, 0n])

		const purchase = createSwapRequest(usdc, ether, "buy", parseEther("1"))
		const purchaseQuote = await requireQuote(protocol, purchase)
		assert.deepEqual(describeQuote(purchaseQuote), ["100% USDC → 0.05% → UNI → 0.3% → ETH"])
		const getChangeOfPurchase = await swapAndCompare(protocol, purchase, purchaseQuote)
		assert.deepEqual([ether, usdc, uniswap].map(getChangeOfPurchase), [parseEther("1"), -purchaseQuote.amountIn, 0n])
	}))

	it("prefer two deep pools to a shallow one", withProtocol(async (protocol) =>
	{
		const { ether, uniswap, usdc } = protocol
		await openPool(protocol, ether, usdc, 3000, 5000, "0.2")
		await openPool(protocol, ether, uniswap, 500, 500, "50")
		await openPool(protocol, uniswap, usdc, 500, 10, "25000")

		const sale = createSwapRequest(ether, usdc, "sell", parseEther("10"))
		assert.deepEqual(describeQuote(await requireQuote(protocol, sale)), ["100% ETH → 0.05% → UNI → 0.05% → USDC"])
		const smallSale = createSwapRequest(ether, usdc, "sell", parseEther("0.0001"))
		assert.deepEqual(describeQuote(await requireQuote(protocol, smallSale)), ["100% ETH → 0.3% → USDC"])
	}))

	it("split a large amount over several routes and pay exactly what was quoted", withProtocol(async (protocol) =>
	{
		const { ether, uniswap, usdc } = protocol
		await openPool(protocol, ether, usdc, 500, 5000, "10")
		await openPool(protocol, ether, usdc, 3000, 5000, "30")
		await openPool(protocol, ether, uniswap, 3000, 500, "20")
		await openPool(protocol, uniswap, usdc, 3000, 10, "10000")

		const amount = parseEther("6") + 7n
		const sale = createSwapRequest(ether, usdc, "sell", amount)
		const saleQuote = await requireQuote(protocol, sale)
		assert.deepEqual(describeQuote(saleQuote), ["60% ETH → 0.3% → USDC", "20% ETH → 0.05% → USDC", "20% ETH → 0.3% → UNI → 0.3% → USDC"])
		assert.equal(saleQuote.amountIn, amount)
		const getChangeOfSale = await swapAndCompare(protocol, sale, saleQuote)
		assert.deepEqual([ether, usdc, uniswap].map(getChangeOfSale), [-amount, saleQuote.amountOut, 0n])

		const purchase = createSwapRequest(usdc, ether, "buy", amount)
		const purchaseQuote = await requireQuote(protocol, purchase)
		assert.ok(purchaseQuote.parts.length > 1)
		const getChangeOfPurchase = await swapAndCompare(protocol, purchase, purchaseQuote)
		assert.deepEqual([ether, usdc, uniswap].map(getChangeOfPurchase), [amount, -purchaseQuote.amountIn, 0n])
	}))

	it("are not offered when the pools cannot serve them", withProtocol(async (protocol) =>
	{
		const { ether, usdc } = protocol
		assert.equal(await loadQuote(protocol, createSwapRequest(ether, usdc, "sell", parseEther("1"))), null)

		await depositEther(protocol, protocol.session, 3000, RANGE, "1")
		assert.equal(await loadQuote(protocol, createSwapRequest(ether, usdc, "sell", parseEther("5000"))), null)
		assert.equal(await loadQuote(protocol, createSwapRequest(ether, usdc, "buy", parseEther("400000"))), null)
	}))

	it("get an automatic slippage that grows for small amounts, between 0.5 and 5 percent", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 3000, RANGE, "50")
		const [large, small] = await Promise.all(["1", "0.0001"].map((amount) =>
			requireQuote(protocol, createSwapRequest(protocol.ether, protocol.usdc, "sell", parseEther(amount)))))

		assert.equal(large.automaticSlippage, 50)
		assert.equal(small.automaticSlippage, 500)
		assert.equal(getSwapLimit(large, "sell", 50), large.amountOut * 9950n / 10000n)
		assert.equal(getSwapLimit(large, "buy", 500), large.amountIn * 105n / 100n)
	}))

	it("are cancelled when the price moved beyond the slippage or the deadline has passed", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 3000, RANGE, "50")
		const request = createSwapRequest(protocol.ether, protocol.usdc, "sell", parseEther("1"))
		const quote = await requireQuote(protocol, request)
		const [{ amountIn, amountOut, percent, route }] = quote.parts
		const outdatedQuote = createQuote([createSwapPart(route, percent, amountIn, amountOut * 102n / 100n)], quote.automaticSlippage)
		const { account, deployment, reader, signer } = protocol.session
		const lateSession = createSession(account, deployment, reader, signer, refuseBatches, -1)

		await assert.rejects(executeSwap(protocol.session, request, outdatedQuote, SLIPPAGE), (error) => /slippage/.test(describeError(error)))
		await assert.rejects(executeSwap(lateSession, request, quote, SLIPPAGE), (error) => /deadline/.test(describeError(error)))
	}))

	it("name the reason when they fail only at the moment when they are confirmed", withProtocol(async (protocol) =>
	{
		const { deployment, ether, reader, session, usdc } = protocol
		await depositEther(protocol, session, 3000, RANGE, "50")
		const manager = getManagerContract(deployment.UniswapV3ManagerAddress, session.signer)
		const path = `${ether.address}000bb8${usdc.address.slice(2)}`
		const call = await manager.swapExactInput.populateTransaction({ path, recipient: session.account, amountIn: parseEther("1"), minAmountOut: 0n })

		await reader.send("evm_setAutomine", [false])
		const bundle = await manager.multicall.populateTransaction(await loadCurrentTime(reader) + 60, [call.data])
		const hash = await session.signer.sendUncheckedTransaction(bundle)
		await reader.send("evm_increaseTime", [120])
		await reader.send("evm_mine", [])
		await assert.rejects(confirmTransaction(session, hash, createCall(bundle.to, bundle.data)), (error) => /deadline/.test(describeError(error)))
	}))

	it("explain errors that come from a pool behind the manager", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, 3000, RANGE, "1")
		const manager = getManagerContract(protocol.deployment.UniswapV3ManagerAddress, protocol.session.signer)
		const path = `${protocol.ether.address}000bb8${protocol.usdc.address.slice(2)}`

		const swap = manager.swapExactInput({ path, recipient: protocol.session.account, amountIn: parseEther("5000"), minAmountOut: 0n })
		await assert.rejects(swap, (error) => describeError(error) === "The pool does not hold enough liquidity.")
	}))
})
