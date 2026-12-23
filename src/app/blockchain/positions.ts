import { decodeBase64, toUtf8String } from "ethers"
import type { Provider } from "ethers"
import { getFeeGrowthInside, getUncollectedAmounts } from "../math/fee_math"
import { createTokenAmounts, getAmountsForLiquidity } from "../math/liquidity_math"
import type { TokenAmounts } from "../math/liquidity_math"
import { createTickRange } from "../math/tick_math"
import { createMemory } from "../utils/memory"
import { getNftManagerContract, getPoolContract } from "./contracts"
import type { OwnedPosition } from "./contracts"
import { createPool, createPoolId, createPosition, createTokenPair } from "./models"
import type { Deployment, Pool, Position, TokenPair } from "./models"
import { loadTokens } from "./tokens"

const POSITIONS_PER_REQUEST = 100

interface PoolDescription {
	pair: TokenPair
	fee: number
}

interface PoolState {
	pair: TokenPair
	pool: Pool
	growth: TokenAmounts
}

const rememberDescription = createMemory<PoolDescription>()
const rememberState = createMemory<PoolState>()
const rememberGrowth = createMemory<TokenAmounts>()
const rememberImage = createMemory<string>()

/** Creates the part of a pool that never changes. */
const createPoolDescription = (pair: TokenPair, fee: number): PoolDescription =>
	({ pair, fee })

/** Creates the state of a pool with the fees that every unit of its liquidity has earned so far. */
const createPoolState = (pair: TokenPair, pool: Pool, growth: TokenAmounts): PoolState =>
	({ pair, pool, growth })

/** Loads the records of all positions of an account, from the oldest to the latest. */
export const loadRecords = async (owner: string, deployment: Deployment, reader: Provider): Promise<OwnedPosition[]> =>
{
	const manager = getNftManagerContract(deployment.UniswapV3NFTManagerAddress, reader)
	const [firstSection, count] = await Promise.all([manager.getPositionsOf(owner, 0, POSITIONS_PER_REQUEST), manager.balanceOf(owner)])
	const starts = Array.from({ length: Math.ceil(Number(count) / POSITIONS_PER_REQUEST) }, (_, index) => index * POSITIONS_PER_REQUEST).slice(1)
	const laterSections = await Promise.all(starts.map((start) => manager.getPositionsOf(owner, start, start + POSITIONS_PER_REQUEST)))

	return [firstSection, ...laterSections]
		.flatMap((section) => [...section])
		.sort((record, other) => Number(record.tokenId - other.tokenId))
}

/** Asks a pool for its tokens and its fee. */
const requestDescription = async (address: string, reader: Provider): Promise<PoolDescription> =>
{
	const contract = getPoolContract(address, reader)
	const [token0Address, token1Address, fee] = await Promise.all([contract.token0(), contract.token1(), contract.fee()])
	const [token0, token1] = await loadTokens([token0Address, token1Address], reader)

	return createPoolDescription(createTokenPair(token0, token1), Number(fee))
}

/** Asks a pool for its price, its liquidity and its fee growth. */
const requestState = async (address: string, reader: Provider): Promise<PoolState> =>
{
	const contract = getPoolContract(address, reader)
	const [{ fee, pair }, slot0, liquidity, growth0, growth1] = await Promise.all([
		rememberDescription(reader, address, () => requestDescription(address, reader)),
		contract.slot0(),
		contract.liquidity(),
		contract.feeGrowthGlobal0X128(),
		contract.feeGrowthGlobal1X128(),
	])
	const pool = createPool(createPoolId(pair, fee), address, slot0.sqrtPriceX96, Number(slot0.tick), liquidity)

	return createPoolState(pair, pool, createTokenAmounts(growth0, growth1))
}

/** Asks a pool for the fees that every unit of liquidity has earned on the other side of a tick. */
const requestGrowth = async (address: string, tick: number, reader: Provider): Promise<TokenAmounts> =>
{
	const { feeGrowthOutside0X128, feeGrowthOutside1X128 } = await getPoolContract(address, reader).ticks(tick)

	return createTokenAmounts(feeGrowthOutside0X128, feeGrowthOutside1X128)
}

/** Completes the record of a position, where positions of the same visit share what they have in common. */
const completeRecord = async (record: OwnedPosition, visit: OwnedPosition[], reader: Provider): Promise<Position> =>
{
	const { liquidity, pool: address, tokenId } = record
	const range = createTickRange(Number(record.lowerTick), Number(record.upperTick))
	const [{ growth, pair, pool }, lowerGrowth, upperGrowth] = await Promise.all([
		rememberState(visit, address, () => requestState(address, reader)),
		...[range.lowerTick, range.upperTick].map((tick) => rememberGrowth(visit, `${address} ${tick}`, () => requestGrowth(address, tick, reader))),
	])

	return createPosition(
		String(tokenId),
		pool,
		pair,
		range,
		liquidity,
		getAmountsForLiquidity(pool.sqrtRatioX96, range, liquidity, false),
		getUncollectedAmounts(
			liquidity,
			getFeeGrowthInside(pool.tick, range, growth, lowerGrowth, upperGrowth),
			createTokenAmounts(record.feeGrowthInside0LastX128, record.feeGrowthInside1LastX128),
			createTokenAmounts(record.tokensOwed0, record.tokensOwed1),
		),
	)
}

/** Loads all positions of an account with the tokens that they hold and the fees that they can collect. */
export const loadPositions = async (owner: string, deployment: Deployment, reader: Provider): Promise<Position[]> =>
{
	const records = await loadRecords(owner, deployment, reader)

	return Promise.all(records.map((record) => completeRecord(record, records, reader)))
}

/** Loads one position, or returns null when it does not belong to the given account. */
export const loadOwnedPosition = async (tokenId: string, owner: string, deployment: Deployment, reader: Provider): Promise<Position | null> =>
{
	const records = (await loadRecords(owner, deployment, reader)).filter((record) => String(record.tokenId) === tokenId)

	return records.length === 0 ? null : completeRecord(records[0], records, reader)
}

/** Asks the position manager to draw a position. */
const requestImage = async (tokenId: string, deployment: Deployment, reader: Provider): Promise<string> =>
{
	const uri = await getNftManagerContract(deployment.UniswapV3NFTManagerAddress, reader).tokenURI(tokenId)
	const { image }: { image: string } = JSON.parse(toUtf8String(decodeBase64(uri.slice(uri.indexOf(",") + 1))))

	return image
}

/** Loads the picture of a position, which depends on nothing but its pool and its range. */
export const loadPositionImage = async ({ pool, range, tokenId }: Position, deployment: Deployment, reader: Provider): Promise<string> =>
	rememberImage(reader, `${pool.address} ${range.lowerTick} ${range.upperTick}`, () => requestImage(tokenId, deployment, reader))

/** Tells whether a position holds nothing any more. */
export const isEmptyPosition = (position: Position): boolean =>
	position.liquidity === 0n && position.fees.amount0 === 0n && position.fees.amount1 === 0n
