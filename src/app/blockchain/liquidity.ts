import type { ContractTransaction } from "ethers"
import { createTokenAmounts, getLiquidityForAmounts, getMinimumAmounts } from "../math/liquidity_math"
import type { TokenAmounts } from "../math/liquidity_math"
import type { TickRange } from "../math/tick_math"
import { getNftManagerContract } from "./contracts"
import type { ContractOf, NftManagerMethods, OwnedPosition } from "./contracts"
import { createPoolId, hasPrice } from "./models"
import type { Position, TokenPair } from "./models"
import { createSpending } from "./permits"
import { getPoolAddress, loadPool } from "./pools"
import { loadRecords } from "./positions"
import type { Session } from "./session"
import { runCalls } from "./transactions"

const OBSERVATION_SLOTS = 64
const MAX_UINT128 = 2n ** 128n - 1n
const FULL_PERCENT = 100

export interface DepositRequest {
	pair: TokenPair
	fee: number
	range: TickRange
	amounts: TokenAmounts
	sqrtRatioX96: bigint
	slippage: number
}

/** Creates a request to deposit two amounts into a range at the price that the user has seen. */
export const createDepositRequest = (
	pair: TokenPair,
	fee: number,
	range: TickRange,
	amounts: TokenAmounts,
	sqrtRatioX96: bigint,
	slippage: number,
): DepositRequest =>
	({ pair, fee, range, amounts, sqrtRatioX96, slippage })

/** Returns the contract that manages the positions, prepared for writing calls. */
const getManager = ({ deployment, reader }: Session): ContractOf<NftManagerMethods> =>
	getNftManagerContract(deployment.UniswapV3NFTManagerAddress, reader)

/** Returns the least amounts that a deposit may use within the slippage of its request. */
const getMinimumDeposit = ({ amounts, range, slippage, sqrtRatioX96 }: DepositRequest): TokenAmounts =>
	getMinimumAmounts(sqrtRatioX96, range, getLiquidityForAmounts(sqrtRatioX96, range, amounts), slippage)

/** Writes the call that creates the pool of a request with its starting price and with room for a price history. */
const writeCreation = async ({ fee, pair, sqrtRatioX96 }: DepositRequest, session: Session): Promise<ContractTransaction> =>
	getManager(session).createAndInitializePoolIfNecessary.populateTransaction({
		tokenA: pair.token0.address,
		tokenB: pair.token1.address,
		fee,
		sqrtPriceX96: sqrtRatioX96,
		observationCardinalityNext: OBSERVATION_SLOTS,
	})

/** Writes the call that adds the amounts of a request to an existing position. */
const writeAddition = async (tokenId: string, request: DepositRequest, session: Session): Promise<ContractTransaction> =>
{
	const minimum = getMinimumDeposit(request)

	return getManager(session).addLiquidity.populateTransaction({
		tokenId,
		amount0Desired: request.amounts.amount0,
		amount1Desired: request.amounts.amount1,
		amount0Min: minimum.amount0,
		amount1Min: minimum.amount1,
	})
}

/** Writes the call that opens a new position with the amounts of a request. */
const writeOpening = async (request: DepositRequest, session: Session): Promise<ContractTransaction> =>
{
	const minimum = getMinimumDeposit(request)

	return getManager(session).mint.populateTransaction({
		recipient: session.account,
		tokenA: request.pair.token0.address,
		tokenB: request.pair.token1.address,
		fee: request.fee,
		lowerTick: request.range.lowerTick,
		upperTick: request.range.upperTick,
		amount0Desired: request.amounts.amount0,
		amount1Desired: request.amounts.amount1,
		amount0Min: minimum.amount0,
		amount1Min: minimum.amount1,
	})
}

/** Runs the calls of a deposit in one transaction, which may spend both of its amounts. */
const runDeposit = async (session: Session, { amounts, pair }: DepositRequest, calls: ContractTransaction[]): Promise<void> =>
	runCalls(session, getManager(session), calls, [
		createSpending(pair.token0.address, amounts.amount0),
		createSpending(pair.token1.address, amounts.amount1),
	])

/** Adds the amounts of a request to an existing position. */
export const addToPosition = async (session: Session, tokenId: string, request: DepositRequest): Promise<void> =>
	runDeposit(session, request, [await writeAddition(tokenId, request, session)])

/** Tells whether a position covers the range of a request in a given pool. */
const isInSameRange = ({ lowerTick, pool, upperTick }: OwnedPosition, poolAddress: string, { range }: DepositRequest): boolean =>
	pool === poolAddress && Number(lowerTick) === range.lowerTick && Number(upperTick) === range.upperTick

/** Deposits into a range with one transaction, which creates the pool first when it is missing and extends an existing position in the same range. */
export const depositLiquidity = async (session: Session, request: DepositRequest): Promise<void> =>
{
	const { account, deployment, reader } = session
	const id = createPoolId(request.pair, request.fee)
	const [pool, records] = await Promise.all([loadPool(id, deployment, reader), loadRecords(account, deployment, reader)])

	const existing = records.find((record) => isInSameRange(record, getPoolAddress(id, deployment), request))
	const deposit = existing ? writeAddition(String(existing.tokenId), request, session) : writeOpening(request, session)

	await runDeposit(session, request, await Promise.all(hasPrice(pool) ? [deposit] : [writeCreation(request, session), deposit]))
}

/** Writes the calls that remove liquidity from a position, which also credits its latest fees, and pay out everything that it is owed. */
const writeWithdrawal = async (position: Position, liquidity: bigint, minimum: TokenAmounts, session: Session): Promise<ContractTransaction[]> =>
{
	const { tokenId } = position
	const manager = getManager(session)
	const [removal, collection] = await Promise.all([
		manager.removeLiquidity.populateTransaction({ tokenId, liquidity, amount0Min: minimum.amount0, amount1Min: minimum.amount1 }),
		manager.collect.populateTransaction({ tokenId, amount0: MAX_UINT128, amount1: MAX_UINT128 }),
	])

	return position.liquidity > 0n ? [removal, collection] : [collection]
}

/** Withdraws a percentage of a position together with all of its fees, within the slippage that the user accepts. */
export const withdrawLiquidity = async (session: Session, position: Position, percent: number, slippage: number): Promise<void> =>
{
	const liquidity = position.liquidity * BigInt(percent) / BigInt(FULL_PERCENT)
	const minimum = getMinimumAmounts(position.pool.sqrtRatioX96, position.range, liquidity, slippage)
	await runCalls(session, getManager(session), await writeWithdrawal(position, liquidity, minimum, session), [])
}

/** Pays out the fees of one or more positions in one transaction and leaves their liquidity as it is. */
export const collectFees = async (session: Session, positions: Position[]): Promise<void> =>
{
	const withdrawals = await Promise.all(positions.map((position) => writeWithdrawal(position, 0n, createTokenAmounts(0n, 0n), session)))
	await runCalls(session, getManager(session), withdrawals.flat(), [])
}
