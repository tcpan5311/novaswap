import { Wallet } from "ethers"
import type { JsonRpcProvider, Provider, Signer } from "ethers"
import { getLimitOrdersContract, getTokenContract } from "../blockchain/contracts"
import { loadWaitingOrders } from "../blockchain/limit_orders"
import type { LimitOrder } from "../blockchain/limit_orders"
import { isLocalChain } from "../blockchain/local_chain"
import { getTokenAddresses } from "../blockchain/models"
import type { Deployment, Pool, Route, Token } from "../blockchain/models"
import { loadPools } from "../blockchain/pools"
import { loadBestRoute } from "../blockchain/quotes"
import { encodeRoute } from "../blockchain/routes"
import { waitForReceipt } from "../blockchain/rpc"
import { createSwapRequest } from "../blockchain/swaps"
import { loadTokens } from "../blockchain/tokens"

/** Returns the account that pays the network fees for filling orders, or null when nobody has set one up for this chain. */
export const findFiller = async (chainId: number, reader: JsonRpcProvider): Promise<Signer | null> =>
{
	if (isLocalChain(chainId)) {
		const accounts = await reader.listAccounts()

		return accounts.length === 0 ? null : accounts[accounts.length - 1]
	}
	const key = process.env.ORDER_FILLER_PRIVATE_KEY

	return key ? new Wallet(key, reader) : null
}

/** Tells whether the owner of an order still holds its tokens and still allows the contract to take them. */
const isFunded = async ({ amountIn, owner, sellToken }: LimitOrder, deployment: Deployment, reader: Provider): Promise<boolean> =>
{
	const token = getTokenContract(sellToken.address, reader)
	const [balance, allowance] = await Promise.all([token.balanceOf(owner), token.allowance(owner, deployment.UniswapV3LimitOrdersAddress)])

	return balance >= amountIn && allowance >= amountIn
}

/** Returns the route that meets the terms of an order, or null as long as its price has not been reached. */
const findFittingRoute = async (order: LimitOrder, tokens: Token[], pools: Pool[], deployment: Deployment, reader: Provider): Promise<Route | null> =>
{
	const request = createSwapRequest(order.sellToken, order.buyToken, "sell", order.amountIn)
	const part = await loadBestRoute(request, tokens, pools, deployment, reader)

	return part !== null && part.amountOut >= order.minAmountOut ? part.route : null
}

/** Fills an order whose price has been reached or closes one that has expired, and tells whether it has been filled. */
const processOrder = async (order: LimitOrder, tokens: Token[], pools: Pool[], deployment: Deployment, filler: Signer, reader: Provider): Promise<boolean> =>
{
	const contract = getLimitOrdersContract(deployment.UniswapV3LimitOrdersAddress, filler)
	if (order.status === "expired") {
		const { hash } = await contract.cancelOrder(order.id)
		await waitForReceipt(hash, reader)

		return false
	}
	if (!await isFunded(order, deployment, reader)) return false

	const route = await findFittingRoute(order, tokens, pools, deployment, reader)
	if (route === null) return false

	const { hash } = await contract.fillOrder(order.id, encodeRoute(route))
	const { status } = await waitForReceipt(hash, reader)

	return status === 1
}

/** Goes through all waiting orders until none of them can be filled any more, and returns how many have been filled. */
export const fillOrders = async (deployment: Deployment, filler: Signer, reader: Provider): Promise<number> =>
{
	const addresses = getTokenAddresses(deployment)
	const orders = await loadWaitingOrders(deployment, addresses, reader)
	if (orders.length === 0) return 0

	const [tokens, pools] = await Promise.all([loadTokens(addresses, reader), loadPools(addresses, deployment, reader)])
	let filledCount = 0
	for (const order of orders) {
		const isFilled = await processOrder(order, tokens, pools, deployment, filler, reader).catch(() => false)
		filledCount += Number(isFilled)
	}

	return filledCount === 0 ? 0 : filledCount + await fillOrders(deployment, filler, reader)
}
