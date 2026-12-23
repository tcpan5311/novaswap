import type { Provider } from "ethers"
import { getLimitOrdersContract } from "./contracts"
import type { OrderRecord } from "./contracts"
import { isSameToken } from "./models"
import type { Deployment, Token } from "./models"
import { createSpending } from "./permits"
import { loadCurrentTime } from "./session"
import type { Session } from "./session"
import { loadToken } from "./tokens"
import { runCalls } from "./transactions"

const STATUSES: OrderStatus[] = ["open", "filled", "cancelled", "expired"]
const ORDERS_PER_REQUEST = 100

export type OrderStatus = "open" | "filled" | "cancelled" | "expired"

export interface LimitOrder {
	id: string
	owner: string
	status: OrderStatus
	sellToken: Token
	buyToken: Token
	amountIn: bigint
	minAmountOut: bigint
	amountOut: bigint
	expiry: number
}

export interface OrderRequest {
	sellToken: Token
	buyToken: Token
	amountIn: bigint
	minAmountOut: bigint
	lifetime: number
}

/** Creates a request to sell an amount for no less than another one within a number of seconds. */
export const createOrderRequest = (sellToken: Token, buyToken: Token, amountIn: bigint, minAmountOut: bigint, lifetime: number): OrderRequest =>
	({ sellToken, buyToken, amountIn, minAmountOut, lifetime })

/** Creates an order from its record in the contract, where a waiting one counts as expired as soon as its time is over. */
const createLimitOrder = (record: OrderRecord, sellToken: Token, buyToken: Token, currentTime: number): LimitOrder =>
{
	const status = STATUSES[Number(record.status)]
	const expiry = Number(record.expiry)

	return {
		id: String(record.id),
		owner: record.owner,
		status: status === "open" && expiry < currentTime ? "expired" : status,
		sellToken,
		buyToken,
		amountIn: record.amountIn,
		minAmountOut: record.minAmountOut,
		amountOut: record.amountOut,
		expiry,
	}
}

/** Completes the records of orders with the descriptions of their tokens. */
const describeOrders = async (records: OrderRecord[], reader: Provider): Promise<LimitOrder[]> =>
{
	const currentTime = await loadCurrentTime(reader)

	return Promise.all(records.map(async (record) =>
	{
		const [sellToken, buyToken] = await Promise.all([record.tokenIn, record.tokenOut].map((address) => loadToken(address, reader)))

		return createLimitOrder(record, sellToken, buyToken, currentTime)
	}))
}

/** Loads all orders of an account, the latest one first. */
export const loadOrders = async (owner: string, deployment: Deployment, reader: Provider): Promise<LimitOrder[]> =>
{
	const contract = getLimitOrdersContract(deployment.UniswapV3LimitOrdersAddress, reader)
	const orders = await describeOrders([...await contract.getOrdersOf(owner)], reader)

	return orders.reverse()
}

/** Loads the orders of all accounts that wait to be filled or to be closed, as far as the application knows their tokens. */
export const loadWaitingOrders = async (deployment: Deployment, knownAddresses: string[], reader: Provider): Promise<LimitOrder[]> =>
{
	const contract = getLimitOrdersContract(deployment.UniswapV3LimitOrdersAddress, reader)
	const count = Number(await contract.getOpenOrderCount())
	const starts = Array.from({ length: Math.ceil(count / ORDERS_PER_REQUEST) }, (_, index) => index * ORDERS_PER_REQUEST)
	const sections = await Promise.all(starts.map((start) => contract.getOpenOrders(start, start + ORDERS_PER_REQUEST)))
	const records = sections.flatMap((section) => [...section])

	return describeOrders(records.filter(({ tokenIn, tokenOut }) => knownAddresses.includes(tokenIn) && knownAddresses.includes(tokenOut)), reader)
}

/** Returns how much of a token the waiting orders of an account will sell. */
export const getReservedAmount = (orders: LimitOrder[], token: Token): bigint =>
	orders
		.filter(({ sellToken, status }) => status === "open" && isSameToken(sellToken, token))
		.reduce((total, { amountIn }) => total + amountIn, 0n)

/** Places an order, for which the contract is allowed to take what all waiting orders of the account sell together. */
export const placeOrder = async (session: Session, request: OrderRequest): Promise<void> =>
{
	const { account, deployment, reader } = session
	const [orders, currentTime] = await Promise.all([loadOrders(account, deployment, reader), loadCurrentTime(reader)])
	const contract = getLimitOrdersContract(deployment.UniswapV3LimitOrdersAddress, reader)
	const call = await contract.placeOrder.populateTransaction({
		tokenIn: request.sellToken.address,
		tokenOut: request.buyToken.address,
		amountIn: request.amountIn,
		minAmountOut: request.minAmountOut,
		expiry: currentTime + request.lifetime,
	})

	await runCalls(session, contract, [call], [createSpending(request.sellToken.address, getReservedAmount(orders, request.sellToken) + request.amountIn)])
}

/** Takes back an order that has not been filled yet. */
export const cancelOrder = async (session: Session, orderId: string): Promise<void> =>
{
	const contract = getLimitOrdersContract(session.deployment.UniswapV3LimitOrdersAddress, session.reader)
	await runCalls(session, contract, [await contract.cancelOrder.populateTransaction(orderId)], [])
}
