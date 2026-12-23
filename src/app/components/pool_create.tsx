"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useMemo, useReducer, useState } from "react"
import type { ReactNode } from "react"
import { createPoolId, getPoolKey } from "../blockchain/models"
import type { Pool } from "../blockchain/models"
import { getStartingRatio, pairFormReducer, readPairForm } from "../forms/pair_form"
import type { PairForm } from "../forms/pair_form"
import { useMarketPools } from "../hooks/use_market_pools"
import { selectTokens } from "../redux/blockchain_selectors"
import { launchPool } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import { getChosenPair } from "../utils/tokens"
import { CreateFrame } from "./liquidity_create/create_frame"
import { PairStep } from "./liquidity_create/pair_step"
import { RangeStep } from "./liquidity_create/range_step"
import { LoadingTable } from "./shared/loading_table"

const POSITIONS_ADDRESS = "/positions"
const POOLS_ADDRESS = "/pools"
const FIRST_STEP = "Select token pair and fees"
const TITLE = "New pool"

/** Shows both steps for a new pool, beginning with the tokens and the fee that the link of the page has brought along. */
const PoolSteps = ({ linkedForm, pools }: { linkedForm: PairForm, pools: Pool[] }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const router = useRouter()
	const [form, update] = useReducer(pairFormReducer, linkedForm)
	const [step, setStep] = useState<1 | 2>(1)
	const { fee, firstToken, secondToken, startingPrice } = form

	const pair = useMemo(() => getChosenPair(firstToken, secondToken), [firstToken, secondToken])
	const chosenPool = useMemo(() =>
	{
		if (pair === null || fee === null) return null
		const match = pools.find(({ id }) => getPoolKey(id) === getPoolKey(createPoolId(pair, fee)))

		return match ? match : null
	}, [fee, pair, pools])
	const sqrtRatioX96 = useMemo(() => getStartingRatio(pair, chosenPool, startingPrice), [chosenPool, pair, startingPrice])

	return (
		<CreateFrame firstStep={FIRST_STEP} parentAddress={POOLS_ADDRESS} parentLabel="Pools" step={step} title={TITLE} onReturn={() => setStep(1)}>
			{step === 1 && (
				<PairStep
					chosenPool={chosenPool}
					form={form}
					isReady={sqrtRatioX96 > 0n}
					pair={pair}
					pools={pools}
					update={update}
					onContinue={() => setStep(2)}
				/>
			)}
			{step === 2 && pair !== null && fee !== null && (
				<RangeStep
					isNewPool
					action="Create pool"
					fee={fee}
					pair={pair}
					sqrtRatioX96={sqrtRatioX96}
					onDeposit={(request) => dispatch(launchPool(request)).unwrap().then(() => router.push(POSITIONS_ADDRESS)).catch(() => null)}
				/>
			)}
		</CreateFrame>
	)
}

/** Shows the page as long as the tokens and the pools are on their way. */
export const PoolCreateFallback = (): ReactNode =>
	<CreateFrame firstStep={FIRST_STEP} parentAddress={POOLS_ADDRESS} parentLabel="Pools" step={1} title={TITLE} onReturn={() => null}>
		<LoadingTable rowCount={5} />
	</CreateFrame>

/** Shows the page on which the user creates a pool together with its first position. */
export const PoolCreate = (): ReactNode =>
{
	const parameters = useSearchParams()
	const tokens = useAppSelector(selectTokens)
	const pools = useMarketPools(null)
	if (tokens.length === 0 || pools === null) return <PoolCreateFallback />

	return <PoolSteps linkedForm={readPairForm(String(parameters.get("tokens")), String(parameters.get("fee")), tokens)} pools={pools} />
}
