import { BaseContract, Interface } from "ethers"
import type { BaseContractMethod, ContractRunner, ContractTransactionResponse } from "ethers"
import factoryAbi from "../contracts/abi/UniswapV3Factory.json"
import limitOrdersAbi from "../contracts/abi/UniswapV3LimitOrders.json"
import managerAbi from "../contracts/abi/UniswapV3Manager.json"
import nftManagerAbi from "../contracts/abi/UniswapV3NFTManager.json"
import poolAbi from "../contracts/abi/UniswapV3Pool.json"
import quoterAbi from "../contracts/abi/UniswapV3Quoter.json"
import tokenAbi from "../contracts/abi/DemoToken.json"

type Read<Arguments extends unknown[], Result> = BaseContractMethod<Arguments, Result, Result>
type Write<Arguments extends unknown[]> = BaseContractMethod<Arguments, ContractTransactionResponse, ContractTransactionResponse>
type Simulation<Arguments extends unknown[], Result> = BaseContractMethod<Arguments, Result, ContractTransactionResponse>

interface Slot0 {
	sqrtPriceX96: bigint
	tick: bigint
	observationIndex: bigint
	observationCardinality: bigint
}

interface TickRecord {
	feeGrowthOutside0X128: bigint
	feeGrowthOutside1X128: bigint
}

interface Observation {
	timestamp: bigint
	initialized: boolean
}

interface PositionRecord {
	pool: string
	lowerTick: bigint
	upperTick: bigint
}

interface Share {
	liquidity: bigint
	feeGrowthInside0LastX128: bigint
	feeGrowthInside1LastX128: bigint
	tokensOwed0: bigint
	tokensOwed1: bigint
}

export interface OwnedPosition {
	tokenId: bigint
	pool: string
	lowerTick: bigint
	upperTick: bigint
	liquidity: bigint
	feeGrowthInside0LastX128: bigint
	feeGrowthInside1LastX128: bigint
	tokensOwed0: bigint
	tokensOwed1: bigint
}

interface CreatePoolParams {
	tokenA: string
	tokenB: string
	fee: number
	sqrtPriceX96: bigint
	observationCardinalityNext: number
}

interface MintParams {
	recipient: string
	tokenA: string
	tokenB: string
	fee: number
	lowerTick: number
	upperTick: number
	amount0Desired: bigint
	amount1Desired: bigint
	amount0Min: bigint
	amount1Min: bigint
}

interface AddLiquidityParams {
	tokenId: string
	amount0Desired: bigint
	amount1Desired: bigint
	amount0Min: bigint
	amount1Min: bigint
}

interface RemoveLiquidityParams {
	tokenId: string
	liquidity: bigint
	amount0Min: bigint
	amount1Min: bigint
}

interface CollectParams {
	tokenId: string
	amount0: bigint
	amount1: bigint
}

interface ExactInputParams {
	path: string
	recipient: string
	amountIn: bigint
	minAmountOut: bigint
}

interface ExactOutputParams {
	path: string
	recipient: string
	amountOut: bigint
	maxAmountIn: bigint
}

interface PlaceOrderParams {
	tokenIn: string
	tokenOut: string
	amountIn: bigint
	minAmountOut: bigint
	expiry: number
}

export interface OrderRecord {
	id: bigint
	owner: string
	expiry: bigint
	status: bigint
	tokenIn: string
	tokenOut: string
	amountIn: bigint
	minAmountOut: bigint
	amountOut: bigint
}

export interface TokenMethods {
	name: Read<[], string>
	symbol: Read<[], string>
	decimals: Read<[], bigint>
	balanceOf: Read<[string], bigint>
	allowance: Read<[string, string], bigint>
	approve: Write<[string, bigint]>
	transfer: Write<[string, bigint]>
	nonces: Read<[string], bigint>
	DOMAIN_SEPARATOR: Read<[], string>
}

export interface FactoryMethods {
	getPoolAddress: Read<[string, string, number], string>
	createPool: Write<[string, string, number]>
}

export interface PoolMethods {
	token0: Read<[], string>
	token1: Read<[], string>
	fee: Read<[], bigint>
	slot0: Read<[], Slot0>
	liquidity: Read<[], bigint>
	feeGrowthGlobal0X128: Read<[], bigint>
	feeGrowthGlobal1X128: Read<[], bigint>
	ticks: Read<[number], TickRecord>
	observations: Read<[number], Observation>
	observe: Read<[number[]], bigint[]>
}

export interface MulticallMethods {
	multicall: Write<[number, string[]]>
	selfPermitIfNecessary: Write<[string, bigint, number, number, string, string]>
}

export interface ManagerMethods extends MulticallMethods {
	swapExactInput: Write<[ExactInputParams]>
	swapExactOutput: Write<[ExactOutputParams]>
}

export interface NftManagerMethods extends MulticallMethods {
	balanceOf: Read<[string], bigint>
	getPositionsOf: Read<[string, number, number], OwnedPosition[]>
	ownerOf: Read<[string], string>
	positions: Read<[string], PositionRecord>
	shares: Read<[string], Share>
	tokenURI: Read<[string], string>
	createAndInitializePoolIfNecessary: Write<[CreatePoolParams]>
	mint: Write<[MintParams]>
	addLiquidity: Write<[AddLiquidityParams]>
	removeLiquidity: Write<[RemoveLiquidityParams]>
	collect: Write<[CollectParams]>
}

export interface QuoterMethods {
	tryMulticall: Simulation<[string[]], string[]>
}

export interface LimitOrdersMethods extends MulticallMethods {
	getOpenOrderCount: Read<[], bigint>
	getOpenOrders: Read<[number, number], OrderRecord[]>
	getOrdersOf: Read<[string], OrderRecord[]>
	placeOrder: Write<[PlaceOrderParams]>
	fillOrder: Write<[string, string]>
	cancelOrder: Write<[string]>
}

export type ContractOf<Methods> = BaseContract & Omit<Methods, keyof BaseContract>

const managerInterface = new Interface(managerAbi)
const quoterInterface = new Interface(quoterAbi)

export const factoryInterface = new Interface(factoryAbi)
export const limitOrdersInterface = new Interface(limitOrdersAbi)
export const nftManagerInterface = new Interface(nftManagerAbi)
export const poolInterface = new Interface(poolAbi)
export const tokenInterface = new Interface(tokenAbi)

export const errorInterface = new Interface(
	[tokenAbi, factoryAbi, poolAbi, managerAbi, nftManagerAbi, quoterAbi, limitOrdersAbi]
		.flatMap((abi) => abi.filter((entry) => entry.type === "error"))
		.filter((entry, index, entries) => entries.findIndex((other) => JSON.stringify(other) === JSON.stringify(entry)) === index),
)

/** Returns the contract of a token. */
export const getTokenContract = (address: string, runner: ContractRunner): ContractOf<TokenMethods> =>
	BaseContract.from<TokenMethods>(address, tokenInterface, runner)

/** Returns the contract that creates pools and knows their addresses. */
export const getFactoryContract = (address: string, runner: ContractRunner): ContractOf<FactoryMethods> =>
	BaseContract.from<FactoryMethods>(address, factoryInterface, runner)

/** Returns the contract of a pool. */
export const getPoolContract = (address: string, runner: ContractRunner): ContractOf<PoolMethods> =>
	BaseContract.from<PoolMethods>(address, poolInterface, runner)

/** Returns the contract that runs swaps. */
export const getManagerContract = (address: string, runner: ContractRunner): ContractOf<ManagerMethods> =>
	BaseContract.from<ManagerMethods>(address, managerInterface, runner)

/** Returns the contract that holds liquidity positions as NFTs. */
export const getNftManagerContract = (address: string, runner: ContractRunner): ContractOf<NftManagerMethods> =>
	BaseContract.from<NftManagerMethods>(address, nftManagerInterface, runner)

/** Returns the contract that simulates swaps. */
export const getQuoterContract = (address: string, runner: ContractRunner): ContractOf<QuoterMethods> =>
	BaseContract.from<QuoterMethods>(address, quoterInterface, runner)

/** Returns the contract that keeps limit orders until somebody fills them. */
export const getLimitOrdersContract = (address: string, runner: ContractRunner): ContractOf<LimitOrdersMethods> =>
	BaseContract.from<LimitOrdersMethods>(address, limitOrdersInterface, runner)
