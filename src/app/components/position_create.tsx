"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useMemo } from "react"
import type { ReactNode } from "react"
import { getPoolKey, hasPrice } from "../blockchain/models"
import type { PoolStatistics } from "../blockchain/pool_statistics"
import { useStatistics } from "../hooks/use_statistics"
import { selectPools } from "../redux/blockchain_selectors"
import { depositTokens } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import { CreateFrame } from "./liquidity_create/create_frame"
import { PoolStep } from "./liquidity_create/pool_step"
import { RangeStep } from "./liquidity_create/range_step"
import { LoadingTable } from "./shared/loading_table"

const PAGE_ADDRESS = "/positions/create"
const LIST_ADDRESS = "/positions"
const FIRST_STEP = "Choose a pool"
const TITLE = "New position"

/** Shows the second step for the pool that the user has chosen, at its latest price. */
const ChosenPool = ({ statistics: { pair, pool } }: { statistics: PoolStatistics }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const router = useRouter()
	const { [getPoolKey(pool.id)]: latestPool } = useAppSelector(selectPools)

	return (
		<RangeStep
			action="Add Liquidity"
			fee={pool.id.fee}
			isNewPool={false}
			pair={pair}
			sqrtRatioX96={(latestPool ? latestPool : pool).sqrtRatioX96}
			onDeposit={(request) => dispatch(depositTokens(request)).unwrap().then(() => router.push(LIST_ADDRESS)).catch(() => null)}
		/>
	)
}

/** Shows the page as long as the pools are on their way. */
export const PositionCreateFallback = (): ReactNode =>
	<CreateFrame firstStep={FIRST_STEP} parentAddress={LIST_ADDRESS} parentLabel="Your positions" step={1} title={TITLE} onReturn={() => null}>
		<LoadingTable rowCount={5} />
	</CreateFrame>

/** Shows the page on which the user opens a position in an existing pool, which is a part of the address as soon as it has been chosen. */
export const PositionCreate = (): ReactNode =>
{
	const router = useRouter()
	const address = useSearchParams().get("pool")
	const statistics = useStatistics(1)
	const chosen = useMemo(() =>
		statistics === null ? [] : statistics.pools.filter(({ pool }) => pool.address === address && hasPrice(pool)), [address, statistics])

	if (statistics === null) return <PositionCreateFallback />

	return (
		<CreateFrame
			firstStep={FIRST_STEP}
			parentAddress={LIST_ADDRESS}
			parentLabel="Your positions"
			step={chosen.length === 0 ? 1 : 2}
			title={TITLE}
			onReturn={() => router.push(PAGE_ADDRESS)}
		>
			{chosen.length === 0 && <PoolStep statistics={statistics} />}
			{chosen.map((match) => <ChosenPool key={match.pool.address} statistics={match} />)}
		</CreateFrame>
	)
}
