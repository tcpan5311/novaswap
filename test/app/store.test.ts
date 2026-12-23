import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ZeroAddress } from "ethers"
import { createDeployment, createPool, createPoolId, createPosition, createToken, createTokenPair, getPoolKey } from "../../src/app/blockchain/models"
import type { Position } from "../../src/app/blockchain/models"
import { createTokenAmounts } from "../../src/app/math/liquidity_math"
import { createTickRange } from "../../src/app/math/tick_math"
import { selectNotice } from "../../src/app/redux/blockchain_selectors"
import { accountChanged, blockchainReducer } from "../../src/app/redux/blockchain_slice"
import {
	loadAccount,
	refreshActivities,
	refreshDeployment,
	refreshPool,
	refreshPosition,
	refreshPositions,
	refreshStatistics,
	refreshTokens,
	replaceContracts,
	restoreConnection,
} from "../../src/app/redux/blockchain_thunks"
import { store } from "../../src/app/redux/store"
import { createAccountData, createBlockchainState, createFailure, createMarketStatistics } from "../../src/app/redux/types"
import type { BlockchainState } from "../../src/app/redux/types"

const OWNER = "0x00000000000000000000000000000000000000A1"
const OTHER = "0x00000000000000000000000000000000000000B2"
const TOKENS = [createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18), createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 18)]
const PAIR = createTokenPair(TOKENS[0], TOKENS[1])
const POOL = createPool(createPoolId(PAIR, 3000), ZeroAddress, 1n, 0, 1n)
const DEPLOYMENT = createDeployment(31_337, 1, Array.from({ length: 8 }, (_, index) => `0x${String(index).padStart(40, "0")}`))
const OTHER_DEPLOYMENT = createDeployment(31_337, 2, Array.from({ length: 8 }, (_, index) => `0x${String(index).padStart(40, "1")}`))

/** Creates a position with a number and nothing in it. */
const createEmptyPosition = (tokenId: string): Position =>
	createPosition(tokenId, POOL, PAIR, createTickRange(-60, 60), 0n, createTokenAmounts(0n, 0n), createTokenAmounts(0n, 0n))

/** Creates the state of an application that is connected and has loaded two positions. */
const createLoadedState = (): BlockchainState =>
	[
		refreshDeployment.fulfilled(DEPLOYMENT, "contracts"),
		refreshTokens.fulfilled(TOKENS, "tokens"),
		restoreConnection.fulfilled(OWNER, "wallet"),
		refreshPool.fulfilled(POOL, "pool", POOL.id),
		refreshPositions.fulfilled(createAccountData(OWNER, [createEmptyPosition("1"), createEmptyPosition("2")]), "positions"),
	].reduce(blockchainReducer, createBlockchainState("restoring"))

describe("store", () =>
{
	it("keeps quiet about failures in the background, but never takes them for a success", async () =>
	{
		await assert.rejects(store.dispatch(refreshStatistics(1)).unwrap())
		assert.equal(selectNotice(store.getState()).id, 0)
	})

	it("reports a failure once, however many actions it has stopped", async () =>
	{
		await assert.rejects(store.dispatch(loadAccount()).unwrap())
		const { id, severity, text } = selectNotice(store.getState())

		assert.deepEqual([id, severity, text], [1, "error", "Connect your wallet first."])
	})
})

describe("state", () =>
{
	it("shows the statistics of the latest request, whichever answer arrives last", () =>
	{
		const state = [
			refreshStatistics.pending("first", 1),
			refreshStatistics.pending("second", 7),
			refreshStatistics.fulfilled(createMarketStatistics(7, []), "second", 7),
			refreshStatistics.fulfilled(createMarketStatistics(1, []), "first", 1),
		].reduce(blockchainReducer, createLoadedState())

		assert.deepEqual(state.statistics, createMarketStatistics(7, []))
	})

	it("ignores what belongs to an earlier request or to another account", () =>
	{
		const state = [
			refreshActivities.pending("first", 1),
			refreshActivities.pending("second", 30),
			refreshActivities.fulfilled(createAccountData(OWNER, []), "first", 1),
			refreshActivities.fulfilled(createAccountData(OTHER, []), "second", 30),
			refreshPositions.fulfilled(createAccountData(OTHER, []), "positions"),
		].reduce(blockchainReducer, createLoadedState())
		assert.deepEqual([state.activities, state.positions === null ? 0 : state.positions.length], [null, 2])

		assert.deepEqual(blockchainReducer(state, refreshActivities.fulfilled(createAccountData(OWNER, []), "second", 30)).activities, [])
	})

	it("shows a position with what the list knows until its latest state arrives", () =>
	{
		const state = blockchainReducer(createLoadedState(), refreshPosition.pending("request", "2"))
		assert.deepEqual(state.selectedPosition, createEmptyPosition("2"))
		assert.equal(blockchainReducer(state, refreshPosition.pending("request", "9")).selectedPosition, null)
	})

	it("keeps a pool as it is when nothing about it has changed", () =>
	{
		const state = createLoadedState()
		const { [getPoolKey(POOL.id)]: pool } = state.pools

		assert.equal(blockchainReducer(state, refreshPool.fulfilled({ ...POOL }, "again", POOL.id)).pools[getPoolKey(POOL.id)], pool)
		assert.equal(blockchainReducer(state, refreshPool.fulfilled({ ...POOL, tick: 5 }, "again", POOL.id)).pools[getPoolKey(POOL.id)].tick, 5)
	})

	it("forgets everything about another account and about other contracts", () =>
	{
		const other = blockchainReducer(createLoadedState(), accountChanged(OTHER))
		assert.deepEqual([other.positions, other.tokens.length, Object.keys(other.pools).length], [null, 2, 1])

		const moved = blockchainReducer(createLoadedState(), refreshDeployment.fulfilled(OTHER_DEPLOYMENT, "contracts"))
		assert.deepEqual([moved.positions, moved.tokens, moved.pools], [null, [], {}])

		const same = blockchainReducer(createLoadedState(), refreshDeployment.fulfilled({ ...DEPLOYMENT }, "contracts"))
		assert.equal(same.tokens.length, 2)
	})

	it("starts anew after a deployment, even when the contracts end up at the same addresses", () =>
	{
		const state = [{ type: replaceContracts.fulfilled.type }, refreshDeployment.fulfilled(DEPLOYMENT, "contracts")]
			.reduce(blockchainReducer, createLoadedState())

		assert.deepEqual([state.deployment, state.account, state.positions, state.tokens, state.pools], [DEPLOYMENT, OWNER, null, [], {}])
	})

	it("remembers why nothing can be loaded until it works again", () =>
	{
		const failure = createFailure("The blockchain cannot be reached.")
		const failed = blockchainReducer(createLoadedState(), { type: refreshTokens.rejected.type, error: failure, meta: { requestId: "tokens", requestStatus: "rejected" } })
		assert.equal(failed.problem, failure.failureText)
		assert.equal(blockchainReducer(failed, refreshTokens.fulfilled(TOKENS, "tokens")).problem, "")
	})
})
