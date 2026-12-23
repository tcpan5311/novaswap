import { createSlice, isAnyOf, isRejected } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import type { LimitOrder } from "../blockchain/limit_orders"
import { getPoolKey, isSameState } from "../blockchain/models"
import type { Deployment, Pool } from "../blockchain/models"
import { NO_ACCOUNT } from "../blockchain/wallet"
import { formatTokenAmount } from "../utils/formatting"
import type { TradeSettings } from "../utils/trade_settings"
import {
	cancelLimitOrder,
	checkLimitOrders,
	collectAllFees,
	collectPositionFees,
	connectWallet,
	deployContracts,
	depositTokens,
	disconnectWallet,
	extendPosition,
	launchPool,
	placeLimitOrder,
	reducePosition,
	refreshActivities,
	refreshBalances,
	refreshDeployment,
	refreshOrders,
	refreshPool,
	refreshPools,
	refreshPosition,
	refreshPositions,
	refreshPriceHistory,
	refreshStatistics,
	refreshTokens,
	replaceContracts,
	restoreConnection,
	sendTokens,
	swapTokens,
} from "./blockchain_thunks"
import { createBlockchainState, createNotice, isFailure } from "./types"
import type { BlockchainState, Notice } from "./types"

const TRANSACTIONS = [
	cancelLimitOrder,
	collectAllFees,
	collectPositionFees,
	deployContracts,
	depositTokens,
	extendPosition,
	launchPool,
	placeLimitOrder,
	reducePosition,
	sendTokens,
	swapTokens,
] as const

const SUCCESS_TEXTS = new Map([
	[cancelLimitOrder.fulfilled.type, "Limit order cancelled"],
	[collectAllFees.fulfilled.type, "Fees collected"],
	[collectPositionFees.fulfilled.type, "Fees collected"],
	[deployContracts.fulfilled.type, "Action successful"],
	[depositTokens.fulfilled.type, "Liquidity added"],
	[extendPosition.fulfilled.type, "Liquidity added"],
	[launchPool.fulfilled.type, "Pool created"],
	[placeLimitOrder.fulfilled.type, "Limit order placed"],
	[reducePosition.fulfilled.type, "Liquidity removed"],
	[sendTokens.fulfilled.type, "Tokens sent"],
	[swapTokens.fulfilled.type, "Swap completed"],
])

/** Shows a message to the user, unless it is empty. */
const announce = (state: BlockchainState, severity: Notice["severity"], text: string): void =>
{
	if (text !== "") state.notice = createNotice(state.notice.id + 1, severity, text)
}

/** Stores the latest state of a pool, unless nothing has changed, so that nobody calculates with it again. */
const storePool = (state: BlockchainState, pool: Pool): void =>
{
	const key = getPoolKey(pool.id)
	if (key in state.pools && isSameState(state.pools[key], pool)) return

	state.pools[key] = pool
}

/** Shows a position with what is known about it from the list of positions, until its latest state has been loaded. */
const previewPosition = (state: BlockchainState, tokenId: string): void =>
{
	if (state.selectedPosition !== null && state.selectedPosition.tokenId === tokenId) return

	const matches = state.positions === null ? [] : state.positions.filter((position) => position.tokenId === tokenId)
	state.selectedPosition = matches.length === 0 ? null : matches[0]
}

/** Stores the latest orders of the account and reports the ones that have been filled since the last time. */
const storeOrders = (state: BlockchainState, orders: LimitOrder[]): void =>
{
	const waitingIds = state.orders.filter(({ status }) => status === "open").map(({ id }) => id)
	const filledOrders = orders.filter(({ id, status }) => status === "filled" && waitingIds.includes(id))
	const texts = filledOrders.map(({ amountIn, amountOut, buyToken, sellToken }) =>
		`${formatTokenAmount(amountIn, sellToken)} sold for ${formatTokenAmount(amountOut, buyToken)}`)

	state.orders = orders
	if (texts.length > 0) announce(state, "success", `Limit order filled: ${texts.join(", ")}`)
}

/** Forgets what belongs to the account. */
const clearAccount = (state: BlockchainState): void =>
{
	state.balances = {}
	state.orders = []
	state.positions = null
	state.selectedPosition = null
	state.activities = null
}

/** Moves on to an account and forgets what belonged to another one. */
const changeAccount = (state: BlockchainState, account: string): void =>
{
	if (account !== state.account) clearAccount(state)
	state.account = account
	state.connection = account === NO_ACCOUNT ? "disconnected" : "connected"
}

/** Forgets the contracts together with everything that has been loaded from them. */
const clearDeployment = (state: BlockchainState): void =>
{
	clearAccount(state)
	state.deployment = null
	state.tokens = []
	state.pools = {}
	state.statistics = null
	state.histories = {}
}

/** Moves on to other contracts and forgets everything about the previous ones, unless they are still the same. */
const changeDeployment = (state: BlockchainState, deployment: Deployment): void =>
{
	if (JSON.stringify(deployment) === JSON.stringify(state.deployment)) return

	clearDeployment(state)
	state.deployment = deployment
}

const blockchainSlice = createSlice({
	name: "blockchain",
	initialState: createBlockchainState("restoring"),
	reducers: {
		/** Follows the user to another account in the wallet. */
		accountChanged: (state, action: PayloadAction<string>) =>
			changeAccount(state, action.payload),

		/** Stores the limits within which transactions may be confirmed. */
		settingsChanged: (state, action: PayloadAction<TradeSettings>) =>
		{
			state.settings = action.payload
		},

		/** Forgets the position that was open, so that the next one starts empty. */
		positionClosed: (state) =>
		{
			state.selectedPosition = null
		},
	},

	/** Stores the results of all requests to the wallet and the chain. */
	extraReducers: (builder) =>
	{
		builder
			.addCase(connectWallet.pending, (state) =>
			{
				state.connection = "connecting"
			})
			.addCase(connectWallet.fulfilled, (state, action) => changeAccount(state, action.payload))
			.addCase(restoreConnection.fulfilled, (state, action) => changeAccount(state, action.payload))
			.addCase(disconnectWallet.fulfilled, (state) => changeAccount(state, NO_ACCOUNT))
			.addCase(replaceContracts.fulfilled, clearDeployment)
			.addCase(refreshDeployment.fulfilled, (state, action) => changeDeployment(state, action.payload))
			.addCase(refreshTokens.fulfilled, (state, action) =>
			{
				state.tokens = action.payload
				state.problem = ""
			})
			.addCase(refreshBalances.fulfilled, (state, { payload }) =>
			{
				if (payload.account === state.account) state.balances = payload.data
			})
			.addCase(refreshPool.fulfilled, (state, action) => storePool(state, action.payload))
			.addCase(refreshPools.fulfilled, (state, action) => action.payload.forEach((pool) => storePool(state, pool)))
			.addCase(refreshStatistics.pending, (state, { meta }) =>
			{
				state.statisticsRequest = meta.requestId
			})
			.addCase(refreshStatistics.fulfilled, (state, { meta, payload }) =>
			{
				if (meta.requestId === state.statisticsRequest) state.statistics = payload
			})
			.addCase(refreshPriceHistory.fulfilled, (state, action) =>
			{
				state.histories[action.payload.key] = action.payload.points
			})
			.addCase(refreshOrders.fulfilled, (state, { payload }) =>
			{
				if (payload.account === state.account) storeOrders(state, payload.data)
			})
			.addCase(checkLimitOrders.fulfilled, (state, action) =>
			{
				state.isFillerReady = action.payload
			})
			.addCase(refreshPositions.fulfilled, (state, { payload }) =>
			{
				if (payload.account === state.account) state.positions = payload.data
			})
			.addCase(refreshActivities.pending, (state, { meta }) =>
			{
				state.activitiesRequest = meta.requestId
			})
			.addCase(refreshActivities.fulfilled, (state, { meta, payload }) =>
			{
				if (meta.requestId === state.activitiesRequest && payload.account === state.account) state.activities = payload.data
			})
			.addCase(refreshPosition.pending, (state, { meta }) => previewPosition(state, meta.arg))
			.addCase(refreshPosition.fulfilled, (state, action) =>
			{
				state.selectedPosition = action.payload
			})
			.addMatcher(isAnyOf(...TRANSACTIONS.map((thunk) => thunk.pending)), (state) =>
			{
				state.isTransacting = true
			})
			.addMatcher(isAnyOf(...TRANSACTIONS.flatMap((thunk) => [thunk.fulfilled, thunk.rejected])), (state, action) =>
			{
				const text = SUCCESS_TEXTS.get(action.type)
				state.isTransacting = false
				if (text) announce(state, "success", text)
			})
			.addMatcher(isAnyOf(connectWallet.rejected, restoreConnection.rejected), (state) =>
			{
				state.connection = "disconnected"
			})
			.addMatcher(isAnyOf(refreshDeployment.rejected, refreshTokens.rejected), (state, { error }) =>
			{
				if (isFailure(error)) state.problem = error.failureText
			})
			.addMatcher(isRejected, (state, { error }) =>
			{
				if (isFailure(error)) announce(state, "error", error.failureText)
			})
	},
})

export const { accountChanged, positionClosed, settingsChanged } = blockchainSlice.actions
export const blockchainReducer = blockchainSlice.reducer
