import { isCallException } from "ethers"
import type { Provider } from "ethers"
import { getQuoterContract } from "./contracts"
import type { ContractOf, QuoterMethods } from "./contracts"
import { getTokenPrice } from "./market_prices"
import { createQuote, createSwapPart, hasPrice } from "./models"
import type { Deployment, Pool, Quote, Route, SwapPart, Token } from "./models"
import { encodeRoute, findRoutes, haveCommonPool } from "./routes"
import { createOffer, findBestSplit } from "./swap_split"
import type { Offer } from "./swap_split"
import { createSwapRequest } from "./swaps"
import type { SwapRequest } from "./swaps"

const FULL_PERCENT = 100
const SHARE_STEP = 5
const SHARES = Array.from({ length: FULL_PERCENT / SHARE_STEP }, (_, index) => (index + 1) * SHARE_STEP)
const NO_ANSWER = "0x"
const ETHER_DECIMALS = 18

const ROUTE_GAS = 2_000
const POOL_GAS = 80_000
const SINGLE_POOL_GAS = 15_000

const SANDWICH_GAS = 100_000
const SANDWICH_POOL_GAS = 70_000
const BASIS_POINTS = 10_000
const LOWEST_SLIPPAGE = 50
const HIGHEST_SLIPPAGE = 500

/** Tells whether a pool has liquidity to trade with at its current price. */
const isTradable = (pool: Pool): boolean =>
	hasPrice(pool) && pool.liquidity > 0n

/** Asks the quoter several questions at once, in smaller groups when the node does not allow that much work in one call. */
const askQuoter = async (questions: string[], quoter: ContractOf<QuoterMethods>): Promise<string[]> =>
{
	try {
		return [...await quoter.tryMulticall.staticCall(questions)]
	} catch (error) {
		if (!isCallException(error)) throw error
		if (questions.length === 1) return [NO_ANSWER]

		const middle = Math.ceil(questions.length / 2)
		const answers = await Promise.all([questions.slice(0, middle), questions.slice(middle)].map((group) => askQuoter(group, quoter)))

		return answers.flat()
	}
}

/** Returns what a route costs or yields for every given share of a swap, without the shares that it cannot serve. */
const quoteRoute = async (route: Route, request: SwapRequest, shares: number[], quoter: ContractOf<QuoterMethods>): Promise<SwapPart[]> =>
{
	const method = request.side === "sell" ? "quoteExactInput" : "quoteExactOutput"
	const path = encodeRoute(route)
	const amounts = shares.map((share) => request.amount * BigInt(share) / BigInt(FULL_PERCENT))
	const answers = await askQuoter(amounts.map((amount) => quoter.interface.encodeFunctionData(method, [path, amount])), quoter)

	return answers.flatMap((answer, index) =>
	{
		const [result]: bigint[] = answer === NO_ANSWER ? [0n] : quoter.interface.decodeFunctionResult(method, answer)
		if (result === 0n || amounts[index] === 0n) return []

		return request.side === "sell"
			? [createSwapPart(route, shares[index], amounts[index], result)]
			: [createSwapPart(route, shares[index], result, amounts[index])]
	})
}

/** Returns the shares of a swap that are worth a question, which is the whole of it unless two routes can work side by side. */
const chooseShares = (routes: Route[]): number[] =>
	routes.some((route, index) => routes.slice(index + 1).some((other) => !haveCommonPool(route, other))) ? SHARES : [FULL_PERCENT]

/** Returns what one unit of gas costs in the smallest units of a token, or nothing when no pool tells the price of ETH. */
const getUnitGasPrice = (gasPrice: bigint, unit: Token, tokens: Token[], pools: Pool[], deployment: Deployment): number =>
{
	const [price] = tokens.filter(({ address }) => address === deployment.EthereumAddress).map((ether) => getTokenPrice(ether, unit, tokens, pools))

	return price ? Number(gasPrice) * price * 10 ** (unit.decimals - ETHER_DECIMALS) : 0
}

/** Values a part of a swap at what is left of it after its network fee, for which the numbers of the router of Uniswap are used. */
const evaluatePart = (part: SwapPart, request: SwapRequest, gasPrice: number): Offer =>
{
	const poolCount = part.route.pools.length
	const gas = ROUTE_GAS + POOL_GAS * poolCount + (poolCount === 1 ? SINGLE_POOL_GAS : 0)
	const cost = BigInt(Math.round(gas * gasPrice))

	return createOffer(part, request.side === "sell" ? part.amountOut - cost : -part.amountIn - cost)
}

/** Adds the units that were lost in rounding to the last part of a swap and asks for its price once more. */
const completeParts = async (parts: SwapPart[], request: SwapRequest, quoter: ContractOf<QuoterMethods>): Promise<SwapPart[]> =>
{
	const amounts = parts.map(({ amountIn, amountOut }) => request.side === "sell" ? amountIn : amountOut)
	const missingAmount = request.amount - amounts.reduce((total, amount) => total + amount, 0n)
	if (parts.length === 0 || missingAmount === 0n) return parts

	const [{ route, percent }] = parts.slice(-1)
	const [lastAmount] = amounts.slice(-1)
	const lastRequest = createSwapRequest(request.sellToken, request.buyToken, request.side, lastAmount + missingAmount)
	const lastParts = await quoteRoute(route, lastRequest, [FULL_PERCENT], quoter)

	return parts.slice(0, -1).concat(lastParts.map(({ amountIn, amountOut }) => createSwapPart(route, percent, amountIn, amountOut)))
}

/** Returns the slippage at which others would have to pay more to exploit a swap than they could gain, within the limits that Uniswap uses. */
const getAutomaticSlippage = (parts: SwapPart[], gasPrice: number): number =>
{
	const gas = parts.reduce((total, { route }) => total + SANDWICH_GAS + SANDWICH_POOL_GAS * route.pools.length, 0)
	const output = parts.reduce((total, { amountOut }) => total + amountOut, 0n)

	return Math.min(Math.max(Math.round(gas * gasPrice / Number(output) * BASIS_POINTS), LOWEST_SLIPPAGE), HIGHEST_SLIPPAGE)
}

/** Returns the best price for a swap, which may be split over several routes through several pools, or null when no route can serve it. */
export const loadBestQuote = async (
	request: SwapRequest,
	tokens: Token[],
	pools: Pool[],
	deployment: Deployment,
	reader: Provider,
): Promise<Quote | null> =>
{
	const quoter = getQuoterContract(deployment.UniswapV3QuoterAddress, reader)
	const routes = findRoutes(request.sellToken, request.buyToken, tokens, pools.filter(isTradable))
	const shares = chooseShares(routes)
	const [offers, fees] = await Promise.all([
		Promise.all(routes.map((route) => quoteRoute(route, request, shares, quoter))),
		reader.getFeeData(),
	])

	const gasPrice = fees.gasPrice === null ? 0n : fees.gasPrice
	const valuedToken = request.side === "sell" ? request.buyToken : request.sellToken
	const valuedGasPrice = getUnitGasPrice(gasPrice, valuedToken, tokens, pools, deployment)
	const split = findBestSplit(offers.flat().map((part) => evaluatePart(part, request, valuedGasPrice)))
	const parts = await completeParts(split.map(({ part }) => part), request, quoter)

	return parts.length === 0
		? null
		: createQuote(parts, getAutomaticSlippage(parts, getUnitGasPrice(gasPrice, request.buyToken, tokens, pools, deployment)))
}

/** Returns the single route that yields the most for an exact amount, or null when no route can sell it. */
export const loadBestRoute = async (
	request: SwapRequest,
	tokens: Token[],
	pools: Pool[],
	deployment: Deployment,
	reader: Provider,
): Promise<SwapPart | null> =>
{
	const quoter = getQuoterContract(deployment.UniswapV3QuoterAddress, reader)
	const routes = findRoutes(request.sellToken, request.buyToken, tokens, pools.filter(isTradable))
	const parts = await Promise.all(routes.map((route) => quoteRoute(route, request, [FULL_PERCENT], quoter)))

	return parts.flat().reduce<SwapPart | null>((best, part) => best === null || part.amountOut > best.amountOut ? part : best, null)
}
