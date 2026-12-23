import { ZeroAddress, isAddress } from "ethers"
import type { TokenAmounts } from "../math/liquidity_math"
import { createPairDecimals } from "../math/price_math"
import type { PairDecimals } from "../math/price_math"
import type { TickRange } from "../math/tick_math"
import { FEE_TIERS } from "./fee_tiers"

const ADDRESS_COUNT = 8
const SECONDS_PER_DAY = 86_400

export interface Deployment {
	ChainId: number
	DeploymentBlock: number
	EthereumAddress: string
	USDCAddress: string
	UniswapAddress: string
	UniswapV3FactoryAddress: string
	UniswapV3ManagerAddress: string
	UniswapV3NFTManagerAddress: string
	UniswapV3QuoterAddress: string
	UniswapV3LimitOrdersAddress: string
}

export interface Token {
	address: string
	name: string
	symbol: string
	decimals: number
}

export interface TokenPair {
	token0: Token
	token1: Token
}

export interface PoolId {
	token0Address: string
	token1Address: string
	fee: number
}

export interface Pool {
	id: PoolId
	address: string
	exists: boolean
	sqrtRatioX96: bigint
	tick: number
	liquidity: bigint
}

export interface PricePoint {
	date: string
	price: number
}

export interface Route {
	tokens: Token[]
	pools: Pool[]
}

export interface SwapPart {
	route: Route
	percent: number
	amountIn: bigint
	amountOut: bigint
}

export interface Quote {
	parts: SwapPart[]
	amountIn: bigint
	amountOut: bigint
	automaticSlippage: number
}

export interface Position {
	tokenId: string
	pool: Pool
	pair: TokenPair
	range: TickRange
	liquidity: bigint
	amounts: TokenAmounts
	fees: TokenAmounts
}

/** Tells whether a value is an object whose properties can be read. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null

/** Creates the record of a deployment from the addresses in the order in which the contracts are deployed. */
export const createDeployment = (chainId: number, block: number, addresses: string[]): Deployment =>
{
	const [factory, manager, nftManager, quoter, limitOrders, ethereum, usdc, uniswap] = addresses

	return {
		ChainId: chainId,
		DeploymentBlock: block,
		EthereumAddress: ethereum,
		USDCAddress: usdc,
		UniswapAddress: uniswap,
		UniswapV3FactoryAddress: factory,
		UniswapV3ManagerAddress: manager,
		UniswapV3NFTManagerAddress: nftManager,
		UniswapV3QuoterAddress: quoter,
		UniswapV3LimitOrdersAddress: limitOrders,
	}
}

/** Reads a deployment from unknown data, or returns null when an address or a number is missing. */
export const parseDeployment = (value: unknown): Deployment | null =>
{
	if (!isRecord(value)) return null

	const addresses = [
		value.UniswapV3FactoryAddress,
		value.UniswapV3ManagerAddress,
		value.UniswapV3NFTManagerAddress,
		value.UniswapV3QuoterAddress,
		value.UniswapV3LimitOrdersAddress,
		value.EthereumAddress,
		value.USDCAddress,
		value.UniswapAddress,
	].filter((address): address is string => typeof address === "string" && isAddress(address))
	const [chainId, block] = [value.ChainId, value.DeploymentBlock].map((number) => typeof number === "number" ? number : NaN)
	const isComplete = addresses.length === ADDRESS_COUNT && Number.isInteger(chainId) && Number.isInteger(block)

	return isComplete ? createDeployment(chainId, block, addresses) : null
}

/** Returns the addresses of the tokens that a deployment comes with. */
export const getTokenAddresses = ({ EthereumAddress, UniswapAddress, USDCAddress }: Deployment): string[] =>
	[EthereumAddress, USDCAddress, UniswapAddress]

/** Creates the description of a token. */
export const createToken = (address: string, name: string, symbol: string, decimals: number): Token =>
	({ address, name, symbol, decimals })

/** Tells whether two descriptions stand for the same token. */
export const isSameToken = (token: Token, other: Token): boolean =>
	token.address.toLowerCase() === other.address.toLowerCase()

/** Creates the pair of two tokens in the order that their pools use. */
export const createTokenPair = (tokenA: Token, tokenB: Token): TokenPair =>
	tokenA.address.toLowerCase() < tokenB.address.toLowerCase() ? { token0: tokenA, token1: tokenB } : { token0: tokenB, token1: tokenA }

/** Creates every pair that a list of tokens can form. */
export const createAllPairs = (tokens: Token[]): TokenPair[] =>
	tokens.flatMap((token, index) => tokens.slice(index + 1).map((other) => createTokenPair(token, other)))

/** Creates the decimals of the tokens in a pair. */
export const getPairDecimals = (pair: TokenPair): PairDecimals =>
	createPairDecimals(pair.token0.decimals, pair.token1.decimals)

/** Creates the identity of a pool from its pair and its fee. */
export const createPoolId = (pair: TokenPair, fee: number): PoolId =>
	({ token0Address: pair.token0.address, token1Address: pair.token1.address, fee })

/** Creates the identities of all pools that some tokens can form, one for every pair and fee tier. */
export const createPoolIds = (tokenAddresses: string[]): PoolId[] =>
	tokenAddresses.flatMap((address, index) => tokenAddresses.slice(index + 1).flatMap((other) =>
	{
		const [token0Address, token1Address] = address.toLowerCase() < other.toLowerCase() ? [address, other] : [other, address]

		return FEE_TIERS.map(({ fee }) => ({ token0Address, token1Address, fee }))
	}))

/** Returns the text under which a pool is stored. */
export const getPoolKey = (id: PoolId): string =>
	`${id.token0Address}-${id.token1Address}-${id.fee}`.toLowerCase()

/** Creates the state of a pool that has been deployed. */
export const createPool = (id: PoolId, address: string, sqrtRatioX96: bigint, tick: number, liquidity: bigint): Pool =>
	({ id, address, exists: true, sqrtRatioX96, tick, liquidity })

/** Creates the state of a pool that nobody has created yet. */
export const createMissingPool = (id: PoolId): Pool =>
	({ id, address: ZeroAddress, exists: false, sqrtRatioX96: 0n, tick: 0, liquidity: 0n })

/** Tells whether a pool has a price, which it needs before it can trade or accept liquidity. */
export const hasPrice = (pool: Pool): boolean =>
	pool.sqrtRatioX96 > 0n

/** Tells whether two states of a pool are the same. */
export const isSameState = (pool: Pool, other: Pool): boolean =>
	pool.address === other.address && pool.sqrtRatioX96 === other.sqrtRatioX96 && pool.tick === other.tick && pool.liquidity === other.liquidity

/** Creates one point of a price history, labelled with the time or, in long histories, with the date. */
export const createPricePoint = (timestamp: number, price: number, period: number): PricePoint =>
{
	const moment = new Date(timestamp * 1000)

	return { date: period > SECONDS_PER_DAY ? moment.toLocaleDateString() : moment.toLocaleTimeString(), price }
}

/** Creates a route that changes its first token into its last one, with one pool between every two of them. */
export const createRoute = (tokens: Token[], pools: Pool[]): Route =>
	({ tokens, pools })

/** Creates the part of a swap that takes one route. */
export const createSwapPart = (route: Route, percent: number, amountIn: bigint, amountOut: bigint): SwapPart =>
	({ route, percent, amountIn, amountOut })

/** Creates the result of a price request with the slippage that suits its size, in hundredths of a percent. */
export const createQuote = (parts: SwapPart[], automaticSlippage: number): Quote =>
	({
		parts,
		amountIn: parts.reduce((total, part) => total + part.amountIn, 0n),
		amountOut: parts.reduce((total, part) => total + part.amountOut, 0n),
		automaticSlippage,
	})

/** Creates the state of a liquidity position. */
export const createPosition = (
	tokenId: string,
	pool: Pool,
	pair: TokenPair,
	range: TickRange,
	liquidity: bigint,
	amounts: TokenAmounts,
	fees: TokenAmounts,
): Position =>
	({ tokenId, pool, pair, range, liquidity, amounts, fees })
