import type { Activity } from "../blockchain/activities"
import type { LimitOrder } from "../blockchain/limit_orders"
import { getPoolKey } from "../blockchain/models"
import type { Deployment, Pool, PoolId, Position, PricePoint, Token } from "../blockchain/models"
import type { PoolStatistics } from "../blockchain/pool_statistics"
import { DEFAULT_SETTINGS } from "../utils/trade_settings"
import type { TradeSettings } from "../utils/trade_settings"

export type Connection = "restoring" | "disconnected" | "connecting" | "connected"

export interface Notice {
	id: number
	severity: "error" | "success"
	text: string
}

export interface Failure {
	failureText: string
}

export interface MarketStatistics {
	days: number
	pools: PoolStatistics[]
}

export interface BlockchainState {
	account: string
	connection: Connection
	deployment: Deployment | null
	tokens: Token[]
	balances: Record<string, bigint>
	positions: Position[] | null
	selectedPosition: Position | null
	pools: Record<string, Pool>
	statistics: MarketStatistics | null
	statisticsRequest: string
	histories: Record<string, PricePoint[]>
	orders: LimitOrder[]
	activities: Activity[] | null
	activitiesRequest: string
	isFillerReady: boolean
	settings: TradeSettings
	isTransacting: boolean
	problem: string
	notice: Notice
}

export interface AccountData<Data> {
	account: string
	data: Data
}

/** Returns the text under which the price history of a pool is stored. */
export const getHistoryKey = (id: PoolId, period: number): string =>
	`${getPoolKey(id)}-${period}`

/** Creates the description of a failure, which is empty when the user does not need to know about it. */
export const createFailure = (failureText: string): Failure =>
	({ failureText })

/** Tells whether an error describes a failure that has been reported already. */
export const isFailure = (error: unknown): error is Failure =>
	typeof error === "object" && error !== null && "failureText" in error

/** Creates a message for the user, numbered so that equal messages are shown again. */
export const createNotice = (id: number, severity: Notice["severity"], text: string): Notice =>
	({ id, severity, text })

/** Creates data that belongs to one account, so that it cannot end up with another one. */
export const createAccountData = <Data>(account: string, data: Data): AccountData<Data> =>
	({ account, data })

/** Creates the statistics of all pools for a number of days. */
export const createMarketStatistics = (days: number, pools: PoolStatistics[]): MarketStatistics =>
	({ days, pools })

/** Creates the state of the application before anything is known, where null stands for lists that have not been loaded yet. */
export const createBlockchainState = (connection: Connection): BlockchainState =>
	({
		account: "",
		connection,
		deployment: null,
		tokens: [],
		balances: {},
		positions: null,
		selectedPosition: null,
		pools: {},
		statistics: null,
		statisticsRequest: "",
		histories: {},
		orders: [],
		activities: null,
		activitiesRequest: "",
		isFillerReady: true,
		settings: DEFAULT_SETTINGS,
		isTransacting: false,
		problem: "",
		notice: createNotice(0, "success", ""),
	})
