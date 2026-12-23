import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Wallet, parseEther } from "ethers"
import { getLimitOrdersContract, getTokenContract } from "../../src/app/blockchain/contracts"
import { cancelOrder, createOrderRequest, getReservedAmount, loadOrders, placeOrder } from "../../src/app/blockchain/limit_orders"
import type { LimitOrder } from "../../src/app/blockchain/limit_orders"
import type { Token } from "../../src/app/blockchain/models"
import { createTransferRequest, transferTokens } from "../../src/app/blockchain/transfers"
import { fillOrders, findFiller } from "../../src/app/server/order_filler"
import { openPool, passTime, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const DAY = 86_400
const SEPOLIA = 11_155_111

/** Loads the orders of the first user. */
const loadOwnOrders = async ({ deployment, reader, session }: Protocol): Promise<LimitOrder[]> =>
	loadOrders(session.account, deployment, reader)

/** Lets the server check all orders and returns how many it has filled. */
const checkOrders = async ({ deployment, reader }: Protocol): Promise<number> =>
{
	const filler = await findFiller(deployment.ChainId, reader)
	assert.ok(filler)

	return fillOrders(deployment, filler, reader)
}

/** Loads how much of a token the first user holds. */
const loadBalance = async ({ reader, session }: Protocol, token: Token): Promise<bigint> =>
	getTokenContract(token.address, reader).balanceOf(session.account)

describe("limit orders", () =>
{
	it("wait until the pools pay the full amount and are filled then", withProtocol(async (protocol) =>
	{
		const { ether, otherSession, session, usdc } = protocol
		await openPool(protocol, ether, usdc, 3000, 5000, "30")
		const [etherBefore, usdcBefore] = await Promise.all([ether, usdc].map((token) => loadBalance(protocol, token)))

		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("5200"), DAY))
		assert.equal(await checkOrders(protocol), 0)
		assert.equal(await loadBalance(protocol, ether), etherBefore)
		assert.deepEqual((await loadOwnOrders(protocol)).map(({ status }) => status), ["open"])

		await sellTokens(protocol, otherSession, usdc, ether, "10000")
		assert.equal(await checkOrders(protocol), 1)
		const [order] = await loadOwnOrders(protocol)
		assert.equal(order.status, "filled")
		assert.ok(order.amountOut >= parseEther("5200"))
		assert.equal(etherBefore - await loadBalance(protocol, ether), parseEther("1"))
		assert.equal(await loadBalance(protocol, usdc) - usdcBefore, order.amountOut)
	}))

	it("take whichever route pays enough, also one through a third token", withProtocol(async (protocol) =>
	{
		const { ether, session, uniswap, usdc } = protocol
		await openPool(protocol, ether, uniswap, 3000, 500, "20")
		await openPool(protocol, uniswap, usdc, 500, 10, "10000")
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("0.1"), parseEther("490"), DAY))

		assert.equal(await checkOrders(protocol), 1)
	}))

	it("reserve the tokens of all waiting orders and can be taken back", withProtocol(async (protocol) =>
	{
		const { ether, session, usdc } = protocol
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("6000"), DAY))
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("2"), parseEther("14000"), DAY))
		assert.equal(getReservedAmount(await loadOwnOrders(protocol), ether), parseEther("3"))
		assert.equal(getReservedAmount(await loadOwnOrders(protocol), usdc), 0n)

		await cancelOrder(session, "0")
		const orders = await loadOwnOrders(protocol)
		assert.deepEqual(orders.map(({ id, status }) => [id, status]), [["1", "open"], ["0", "cancelled"]])
		assert.equal(getReservedAmount(orders, ether), parseEther("2"))
	}))

	it("count as expired after their time and are closed by the next check", withProtocol(async (protocol) =>
	{
		const { deployment, ether, reader, session, usdc } = protocol
		await openPool(protocol, ether, usdc, 3000, 5000, "30")
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("1"), DAY))
		await passTime(protocol, DAY + 60)
		assert.deepEqual((await loadOwnOrders(protocol)).map(({ status }) => status), ["expired"])

		const contract = getLimitOrdersContract(deployment.UniswapV3LimitOrdersAddress, reader)
		assert.equal(await contract.getOpenOrderCount(), 1n)
		assert.equal(await checkOrders(protocol), 0)
		assert.equal(await contract.getOpenOrderCount(), 0n)
		assert.deepEqual((await loadOwnOrders(protocol)).map(({ status }) => status), ["expired"])
	}))

	it("stay open as long as their owner does not hold the tokens", withProtocol(async (protocol) =>
	{
		const { ether, otherSession, session, usdc } = protocol
		await openPool(protocol, ether, usdc, 3000, 5000, "30")
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("4000"), DAY))
		await transferTokens(session, createTransferRequest(ether, otherSession.account, await loadBalance(protocol, ether)))
		assert.equal(await checkOrders(protocol), 0)

		await transferTokens(otherSession, createTransferRequest(ether, session.account, parseEther("1")))
		assert.equal(await checkOrders(protocol), 1)
		assert.equal(await loadBalance(protocol, ether), 0n)
	}))

	it("need an account with a key on a public blockchain", withProtocol(async ({ reader }) =>
	{
		const wallet = Wallet.createRandom()
		assert.equal(await findFiller(SEPOLIA, reader), null)

		process.env.ORDER_FILLER_PRIVATE_KEY = wallet.privateKey
		const filler = await findFiller(SEPOLIA, reader)
		delete process.env.ORDER_FILLER_PRIVATE_KEY
		assert.ok(filler)
		assert.equal(await filler.getAddress(), wallet.address)
	}))
})
