"use client"

import { IconStack2 } from "@tabler/icons-react"
import Link from "next/link"
import { useMemo } from "react"
import type { ReactNode } from "react"
import { hasPrice } from "../blockchain/models"
import { isEmptyPosition } from "../blockchain/positions"
import { useKnownPools } from "../hooks/use_known_pools"
import { usePortfolio } from "../hooks/use_portfolio"
import { useStatistics } from "../hooks/use_statistics"
import { selectIsConnected } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"
import { LiquidityFrame } from "./liquidity/liquidity_frame"
import { PoolLinks } from "./liquidity/pool_links"
import { PositionList } from "./positions/position_list"
import { ConnectCard } from "./shared/connect_card"
import { EmptyState } from "./shared/empty_state"
import { LoadingTable } from "./shared/loading_table"

const TOP_POOL_COUNT = 5

/** Shows the positions that the user has open, or why there are none, at the prices that the list of the top pools loads. */
const OwnPositions = (): ReactNode =>
{
	const portfolio = usePortfolio(useKnownPools())
	const worths = useMemo(() =>
		portfolio === null ? null : portfolio.positions.filter(({ position }) => !isEmptyPosition(position)), [portfolio])
	if (worths === null) return <div className="mt-6"><LoadingTable rowCount={3} /></div>
	if (worths.length > 0) return <PositionList worths={worths} />

	return (
		<div className="mt-6">
			<EmptyState hint="Choose a pool below, or create your own, and earn a share of its fees." icon={<IconStack2 size={26} />} title="You have no open positions">
				{null}
			</EmptyState>
		</div>
	)
}

/** Shows the pools that hold the most, with a link to all of them. */
const TopPools = (): ReactNode =>
{
	const statistics = useStatistics(1)
	const pools = useMemo(() =>
		statistics === null
			? []
			: statistics.pools.filter(({ pool }) => hasPrice(pool)).sort((pool, other) => other.value - pool.value).slice(0, TOP_POOL_COUNT), [statistics])

	return (
		<section className="mt-12">
			<div className="mb-4 flex items-center justify-between gap-4">
				<h2 className="text-xl font-heavy text-purple-800">Top pools</h2>
				<Link className="font-semibold text-purple-600 hover:underline" href="/pools">See all pools</Link>
			</div>
			{statistics === null
				? <LoadingTable rowCount={TOP_POOL_COUNT} />
				: <PoolLinks days={statistics.days} emptyText="Nobody has created a pool yet." pools={pools} rowsPerPage={TOP_POOL_COUNT} />}
		</section>
	)
}

/** Shows the page with the positions of the user and the pools in which most others are. */
export const Positions = (): ReactNode =>
{
	const isConnected = useAppSelector(selectIsConnected)

	return (
		<LiquidityFrame hint="Supply liquidity to a pool and earn a share of its fees." title="Your positions">
			{isConnected
				? <OwnPositions />
				: <div className="mt-6"><ConnectCard hint="Connect your wallet to view your current position" title="Welcome to your positions" /></div>}
			<TopPools />
		</LiquidityFrame>
	)
}
