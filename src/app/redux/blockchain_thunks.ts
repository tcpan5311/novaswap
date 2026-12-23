import { createAsyncThunk } from "@reduxjs/toolkit"
import type { AsyncThunk } from "@reduxjs/toolkit"
import { formatUnits } from "ethers"
import { loadRecentActivities } from "../blockchain/activities"
import type { Activity } from "../blockchain/activities"
import { describeError } from "../blockchain/errors"
import { addToPosition, collectFees, depositLiquidity, withdrawLiquidity } from "../blockchain/liquidity"
import type { DepositRequest } from "../blockchain/liquidity"
import { cancelOrder, loadOrders, placeOrder } from "../blockchain/limit_orders"
import type { LimitOrder, OrderRequest } from "../blockchain/limit_orders"
import { createPoolId, getPairDecimals, getTokenAddresses } from "../blockchain/models"
import type { Deployment, Pool, PoolId, Position, PricePoint, Quote, Token, TokenPair } from "../blockchain/models"
import { loadPoolStatistics } from "../blockchain/pool_statistics"
import { loadPool, loadPools, loadPriceHistory } from "../blockchain/pools"
import { loadOwnedPosition, loadPositionImage, loadPositions } from "../blockchain/positions"
import { loadBestQuote } from "../blockchain/quotes"
import { getReader } from "../blockchain/rpc"
import { createSession, requireContracts } from "../blockchain/session"
import type { Session } from "../blockchain/session"
import { executeSwap } from "../blockchain/swaps"
import type { SwapRequest } from "../blockchain/swaps"
import { loadBalances, loadTokens } from "../blockchain/tokens"
import { transferTokens } from "../blockchain/transfers"
import type { TransferRequest } from "../blockchain/transfers"
import { NO_ACCOUNT, connectToWallet, disconnectFromWallet, getWalletSigner, restoreWallet, sendWalletBatch } from "../blockchain/wallet"
import { requestContractDeployment, requestDeployment, requestOrderCheck, requestPositionId, requestPositionToken } from "./api"
import type { AppDispatch, RootState } from "./store"
import { createAccountData, createFailure, createMarketStatistics, getHistoryKey, isFailure } from "./types"
import type { AccountData, Failure, MarketStatistics } from "./types"

interface ThunkConfig {
	state: RootState
	dispatch: AppDispatch
	serializedErrorType: Failure
}

interface ThunkTools {
	dispatch: AppDispatch
	getState: () => RootState
}

/** Describes a failure in a sentence, unless another thunk has reported it already. */
const reportError = (error: unknown): Failure =>
	createFailure(isFailure(error) ? "" : describeError(error))

/** Creates a thunk whose failures carry a sentence for the user. */
const createAppThunk = <Result, Argument = void>(
	name: string,
	run: (argument: Argument, tools: ThunkTools) => Promise<Result>,
): AsyncThunk<Result, Argument, ThunkConfig> =>
	createAsyncThunk<Result, Argument, ThunkConfig>(`blockchain/${name}`, run, { serializeError: reportError })

/** Describes any failure with an empty text, for which no message is shown. */
const ignoreError = (): Failure =>
	createFailure("")

/** Creates a thunk that works in the background, where a failure is not worth a message. */
const createQuietThunk = <Result, Argument = void>(
	name: string,
	run: (argument: Argument, tools: ThunkTools) => Promise<Result>,
): AsyncThunk<Result, Argument, ThunkConfig> =>
	createAsyncThunk<Result, Argument, ThunkConfig>(`blockchain/${name}`, run, { serializeError: ignoreError })

/** Returns the contracts that are in use, which are known as soon as the page has asked the server for them. */
const requireDeployment = (state: RootState): Deployment =>
{
	const { deployment } = state.blockchain
	if (deployment === null) throw new Error("The contracts are not known yet. Reload the page.")

	return deployment
}

/** Returns the connected account. */
const requireAccount = (state: RootState): string =>
{
	const { account } = state.blockchain
	if (account === NO_ACCOUNT) throw new Error("Connect your wallet first.")

	return account
}

/** Prepares the connected account for sending transactions. */
const openSession = async (state: RootState): Promise<Session> =>
{
	const account = requireAccount(state)
	const deployment = requireDeployment(state)
	const { ChainId } = deployment
	const { deadlineMinutes } = state.blockchain.settings
	const signer = await getWalletSigner(account, ChainId)

	return createSession(account, deployment, getReader(ChainId), signer, (calls) => sendWalletBatch(account, ChainId, calls), deadlineMinutes)
}

/** Asks the server for the addresses of the contracts. */
export const refreshDeployment = createAppThunk("refreshDeployment", async (): Promise<Deployment> =>
	requestDeployment())

/** Loads the tokens that can be traded and makes sure that the blockchain holds the current contracts. */
export const refreshTokens = createAppThunk("refreshTokens", async (_: void, { getState }): Promise<Token[]> =>
{
	const deployment = requireDeployment(getState())
	const reader = getReader(deployment.ChainId)
	const [tokens] = await Promise.all([loadTokens(getTokenAddresses(deployment), reader), requireContracts(deployment, reader)])

	return tokens
})

/** Loads everything that is the same for all accounts and that every page needs. */
export const openMarket = createAppThunk("openMarket", async (_: void, { dispatch }): Promise<void> =>
{
	await dispatch(refreshDeployment()).unwrap()
	await dispatch(refreshTokens()).unwrap()
})

/** Reconnects a wallet that was connected during an earlier visit. */
export const restoreConnection = createAppThunk("restoreConnection", async (): Promise<string> =>
	restoreWallet())

/** Connects the wallet of the user, while the page makes sure that it knows the current contracts. */
export const connectWallet = createAppThunk("connectWallet", async (_: void, { dispatch }): Promise<string> =>
{
	const { ChainId } = await dispatch(refreshDeployment()).unwrap()
	const [account] = await Promise.all([connectToWallet(ChainId), dispatch(refreshTokens())])

	return account
})

/** Disconnects the wallet of the user. */
export const disconnectWallet = createAppThunk("disconnectWallet", async (): Promise<void> =>
	disconnectFromWallet())

/** Loads how much of every token the account holds. */
export const refreshBalances = createAppThunk("refreshBalances", async (_: void, { getState }): Promise<AccountData<Record<string, bigint>>> =>
{
	const account = requireAccount(getState())
	const deployment = requireDeployment(getState())

	return createAccountData(account, await loadBalances(getTokenAddresses(deployment), account, getReader(deployment.ChainId)))
})

/** Loads the limit orders of the account. */
export const refreshOrders = createQuietThunk("refreshOrders", async (_: void, { getState }): Promise<AccountData<LimitOrder[]>> =>
{
	const account = requireAccount(getState())
	const deployment = requireDeployment(getState())

	return createAccountData(account, await loadOrders(account, deployment, getReader(deployment.ChainId)))
})

/** Loads what every page shows about the account that has just been connected. */
export const loadAccount = createAppThunk("loadAccount", async (_: void, { dispatch }): Promise<void> =>
{
	await Promise.all([dispatch(refreshBalances()).unwrap(), dispatch(refreshOrders())])
})

/** Loads the pools of all pairs that some tokens can form, listed by their addresses. */
export const refreshPools = createAppThunk("refreshPools", async (tokenAddresses: string[], { getState }): Promise<Pool[]> =>
{
	const deployment = requireDeployment(getState())

	return loadPools(tokenAddresses, deployment, getReader(deployment.ChainId))
})

/** Loads the pools of all pairs that can be traded. */
export const refreshMarketPools = createAppThunk("refreshMarketPools", async (_: void, { dispatch, getState }): Promise<Pool[]> =>
	dispatch(refreshPools(getTokenAddresses(requireDeployment(getState())))).unwrap())

/** Loads the state of one pool. */
export const refreshPool = createAppThunk("refreshPool", async (id: PoolId, { getState }): Promise<Pool> =>
{
	const deployment = requireDeployment(getState())

	return loadPool(id, deployment, getReader(deployment.ChainId))
})

/** Loads the latest state and the price history of a pool. */
export const refreshPriceHistory = createAppThunk(
	"refreshPriceHistory",
	async ({ id, pair, period }: { id: PoolId, pair: TokenPair, period: number }, { dispatch, getState }): Promise<{ key: string, points: PricePoint[] }> =>
	{
		const pool = await dispatch(refreshPool(id)).unwrap()
		const reader = getReader(requireDeployment(getState()).ChainId)

		return { key: getHistoryKey(id, period), points: await loadPriceHistory(pool, getPairDecimals(pair), period, reader) }
	},
)

/** Loads the value, the earnings and the volume of all pools, which works without a wallet. */
export const refreshStatistics = createQuietThunk("refreshStatistics", async (days: number, { dispatch, getState }): Promise<MarketStatistics> =>
{
	const deployment = requireDeployment(getState())
	const reader = getReader(deployment.ChainId)
	const [tokens, pools] = await Promise.all([loadTokens(getTokenAddresses(deployment), reader), dispatch(refreshMarketPools()).unwrap()])
	const [dollar] = tokens.filter(({ address }) => address === deployment.USDCAddress)

	return createMarketStatistics(days, await loadPoolStatistics(days, tokens, dollar, pools, deployment, reader))
})

/** Loads what the account has done in a number of days. */
export const refreshActivities = createQuietThunk("refreshActivities", async (days: number, { getState }): Promise<AccountData<Activity[]>> =>
{
	const account = requireAccount(getState())
	const deployment = requireDeployment(getState())

	return createAccountData(account, await loadRecentActivities(account, days, deployment, getReader(deployment.ChainId)))
})

/** Asks for the best price of a swap among all routes through the given pools. */
export const requestQuote = createAppThunk(
	"requestQuote",
	async ({ request, pools }: { request: SwapRequest, pools: Pool[] }, { getState }): Promise<Quote | null> =>
	{
		const deployment = requireDeployment(getState())

		return loadBestQuote(request, getState().blockchain.tokens, pools, deployment, getReader(deployment.ChainId))
	},
)

/** Loads all positions of the account. */
export const refreshPositions = createAppThunk("refreshPositions", async (_: void, { getState }): Promise<AccountData<Position[]>> =>
{
	const account = requireAccount(getState())
	const deployment = requireDeployment(getState())

	return createAccountData(account, await loadPositions(account, deployment, getReader(deployment.ChainId)))
})

/** Loads the picture of a position. */
export const requestPositionImage = createAppThunk("requestPositionImage", async (position: Position, { getState }): Promise<string> =>
{
	const deployment = requireDeployment(getState())

	return loadPositionImage(position, deployment, getReader(deployment.ChainId))
})

/** Signs the link to a position together with everything that the position still holds. */
export const signPositionLink = createAppThunk("signPositionLink", async ({ amounts, fees, pair, tokenId }: Position): Promise<string> =>
	requestPositionToken(
		tokenId,
		formatUnits(amounts.amount0 + fees.amount0, pair.token0.decimals),
		formatUnits(amounts.amount1 + fees.amount1, pair.token1.decimals),
	))

/** Loads one position of the account, or returns null when it belongs to somebody else. */
export const refreshPosition = createAppThunk("refreshPosition", async (tokenId: string, { getState }): Promise<Position | null> =>
{
	const account = requireAccount(getState())
	const deployment = requireDeployment(getState())

	return loadOwnedPosition(tokenId, account, deployment, getReader(deployment.ChainId))
})

/** Opens the position behind a signed link, or returns null when the link does not lead to a position of the account. */
export const openPosition = createAppThunk("openPosition", async (token: string, { dispatch }): Promise<Position | null> =>
{
	const tokenId = await requestPositionId(token)

	return tokenId === "" ? null : dispatch(refreshPosition(tokenId)).unwrap()
})

/** Returns how many orders of the account wait for their price. */
const countWaitingOrders = (state: RootState): number =>
	state.blockchain.orders.filter(({ status }) => status === "open").length

/** Has all limit orders filled whose price has been reached, loads what has changed and tells whether the server is able to fill orders at all. */
export const checkLimitOrders = createQuietThunk("checkLimitOrders", async (_: void, { dispatch, getState }): Promise<boolean> =>
{
	const waitingCount = countWaitingOrders(getState())
	const { filledCount, isFillerReady } = await requestOrderCheck()
	await dispatch(refreshOrders())
	if (filledCount > 0 || countWaitingOrders(getState()) < waitingCount) {
		await Promise.all([dispatch(refreshBalances()), dispatch(refreshMarketPools())])
	}

	return isFillerReady
})

/** Sends transactions and then loads the balances and whatever else has changed, also when one of them failed. */
const transact = async (
	{ dispatch, getState }: ThunkTools,
	send: (session: Session) => Promise<void>,
	refresh: () => Promise<unknown>,
): Promise<void> =>
{
	try {
		await send(await openSession(getState()))
	} finally {
		await Promise.all([dispatch(refreshBalances()), refresh()])
		dispatch(checkLimitOrders())
	}
}

/** Runs a swap within the slippage that the user accepts. */
export const swapTokens = createAppThunk(
	"swapTokens",
	async (
		{ request, quote, slippage }: { request: SwapRequest, quote: Quote, slippage: number },
		tools,
	): Promise<void> =>
		transact(
			tools,
			(session) => executeSwap(session, request, quote, slippage),
			() => tools.dispatch(refreshMarketPools()),
		),
)

/** Sends tokens to another account. */
export const sendTokens = createAppThunk("sendTokens", async (request: TransferRequest, tools): Promise<void> =>
	transact(tools, (session) => transferTokens(session, request), async () => null))

/** Places a limit order. */
export const placeLimitOrder = createAppThunk("placeLimitOrder", async (request: OrderRequest, tools): Promise<void> =>
	transact(tools, (session) => placeOrder(session, request), () => tools.dispatch(refreshOrders())))

/** Takes back a limit order. */
export const cancelLimitOrder = createAppThunk("cancelLimitOrder", async (orderId: string, tools): Promise<void> =>
	transact(tools, (session) => cancelOrder(session, orderId), () => tools.dispatch(refreshOrders())))

/** Makes a deposit, which also creates its pool when it is missing, and loads what it has changed. */
const deposit = async (request: DepositRequest, tools: ThunkTools): Promise<void> =>
	transact(
		tools,
		(session) => depositLiquidity(session, request),
		() => Promise.all([tools.dispatch(refreshPool(createPoolId(request.pair, request.fee))), tools.dispatch(refreshPositions())]),
	)

/** Opens a position, or extends the one that covers the same range. */
export const depositTokens = createAppThunk("depositTokens", async (request: DepositRequest, tools): Promise<void> =>
	deposit(request, tools))

/** Creates a pool together with its first position. */
export const launchPool = createAppThunk("launchPool", async (request: DepositRequest, tools): Promise<void> =>
	deposit(request, tools))

/** Adds tokens to a position. */
export const extendPosition = createAppThunk(
	"extendPosition",
	async ({ tokenId, request }: { tokenId: string, request: DepositRequest }, tools): Promise<void> =>
		transact(tools, (session) => addToPosition(session, tokenId, request), () => tools.dispatch(refreshPosition(tokenId))),
)

/** Withdraws a percentage of a position together with its fees. */
export const reducePosition = createAppThunk(
	"reducePosition",
	async ({ position, percent, slippage }: { position: Position, percent: number, slippage: number }, tools): Promise<void> =>
		transact(
			tools,
			(session) => withdrawLiquidity(session, position, percent, slippage),
			() => tools.dispatch(refreshPosition(position.tokenId)),
		),
)

/** Collects the fees of a position. */
export const collectPositionFees = createAppThunk("collectPositionFees", async (position: Position, tools): Promise<void> =>
	transact(tools, (session) => collectFees(session, [position]), () => tools.dispatch(refreshPosition(position.tokenId))))

/** Collects the fees of several positions with a single confirmation. */
export const collectAllFees = createAppThunk("collectAllFees", async (positions: Position[], tools): Promise<void> =>
	transact(tools, (session) => collectFees(session, positions), () => tools.dispatch(refreshPositions())))

/** Has the server deploy all contracts to the local chain, which may end up at the same addresses as the ones on an earlier chain. */
export const replaceContracts = createAppThunk("replaceContracts", async (): Promise<void> =>
	requestContractDeployment())

/** Deploys all contracts to the local chain and starts to use them. */
export const deployContracts = createAppThunk("deployContracts", async (_: void, { dispatch }): Promise<void> =>
{
	await dispatch(replaceContracts()).unwrap()
	await dispatch(openMarket()).unwrap()
})
