import type { Activity } from "../blockchain/activities"
import type { LimitOrder } from "../blockchain/limit_orders"
import type { Deployment, Pool, PoolId, Position, PricePoint, Token } from "../blockchain/models"
import type { TradeSettings } from "../utils/trade_settings"
import type { RootState } from "./store"
import { getHistoryKey } from "./types"
import type { Connection, MarketStatistics, Notice } from "./types"

/** Returns the address of the connected account, or an empty text. */
export const selectAccount = (state: RootState): string =>
	state.blockchain.account

/** Returns how far the application is connected to a wallet. */
export const selectConnection = (state: RootState): Connection =>
	state.blockchain.connection

/** Tells whether a wallet is connected. */
export const selectIsConnected = (state: RootState): boolean =>
	state.blockchain.connection === "connected"

/** Tells whether the contracts and the account are known, so that data of the account can be loaded. */
export const selectIsAccountReady = (state: RootState): boolean =>
	state.blockchain.connection === "connected" && state.blockchain.deployment !== null

/** Returns the addresses of the contracts that are in use. */
export const selectDeployment = (state: RootState): Deployment | null =>
	state.blockchain.deployment

/** Returns the tokens that can be traded. */
export const selectTokens = (state: RootState): Token[] =>
	state.blockchain.tokens

/** Returns the token whose value is one dollar, or null as long as the tokens are unknown. */
export const selectDollar = (state: RootState): Token | null =>
{
	const { deployment, tokens } = state.blockchain
	const dollar = tokens.find(({ address }) => deployment !== null && address === deployment.USDCAddress)

	return dollar ? dollar : null
}

/** Returns what the account holds of every token, listed by token address. */
export const selectBalances = (state: RootState): Record<string, bigint> =>
	state.blockchain.balances

/** Returns the positions of the account, or null as long as they have not been loaded. */
export const selectPositions = (state: RootState): Position[] | null =>
	state.blockchain.positions

/** Returns what the account has done, the latest first, or null as long as it has not been loaded. */
export const selectActivities = (state: RootState): Activity[] | null =>
	state.blockchain.activities

/** Returns the latest statistics of all pools, or null as long as they have not been loaded. */
export const selectStatistics = (state: RootState): MarketStatistics | null =>
	state.blockchain.statistics

/** Returns the position that is open on the details page. */
export const selectSelectedPosition = (state: RootState): Position | null =>
	state.blockchain.selectedPosition

/** Returns the limit orders of the account, the latest one first. */
export const selectOrders = (state: RootState): LimitOrder[] =>
	state.blockchain.orders

/** Tells whether the server has an account that fills limit orders on this chain. */
export const selectIsFillerReady = (state: RootState): boolean =>
	state.blockchain.isFillerReady

/** Returns the settings that apply to all transactions. */
export const selectSettings = (state: RootState): TradeSettings =>
	state.blockchain.settings

/** Tells whether a transaction is on its way. */
export const selectIsTransacting = (state: RootState): boolean =>
	state.blockchain.isTransacting

/** Returns the reason why nothing can be loaded from the blockchain, or an empty text when everything is in order. */
export const selectProblem = (state: RootState): string =>
	state.blockchain.problem

/** Returns the latest message for the user. */
export const selectNotice = (state: RootState): Notice =>
	state.blockchain.notice

/** Returns all pools that have been loaded, listed by their key. */
export const selectPools = (state: RootState): Record<string, Pool> =>
	state.blockchain.pools

/** Returns the price history of a pool in the latest period, or null while it is not loaded. */
export const selectHistory = (state: RootState, id: PoolId, period: number): PricePoint[] | null =>
{
	const key = getHistoryKey(id, period)

	return key in state.blockchain.histories ? state.blockchain.histories[key] : null
}
