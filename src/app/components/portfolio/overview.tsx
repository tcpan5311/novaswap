"use client"

import { useMemo } from "react"
import type { ReactNode } from "react"
import { isEmptyPosition } from "../../blockchain/positions"
import { useMarketPools } from "../../hooks/use_market_pools"
import { usePortfolio } from "../../hooks/use_portfolio"
import { LoadingTable } from "../shared/loading_table"
import { PositionTable } from "./position_table"
import { QuickActions } from "./quick_actions"
import { RecentActivity } from "./recent_activity"
import { SectionHeader } from "./section_header"
import { TokenTable } from "./token_table"
import { TotalValue } from "./total_value"

const POSITION_COUNT = 5

/** Shows the most important parts of the portfolio on one page. */
export const Overview = (): ReactNode =>
{
	const portfolio = usePortfolio(useMarketPools(null))
	const openPositions = useMemo(() =>
		portfolio === null ? [] : portfolio.positions.filter(({ position }) => !isEmptyPosition(position)), [portfolio])
	if (portfolio === null) return <LoadingTable rowCount={6} />

	return (
		<div className="grid gap-x-6 gap-y-8 lg:grid-cols-3">
			<div className="flex min-w-0 flex-col gap-8 lg:col-span-2">
				<TotalValue portfolio={portfolio} />
				<section>
					<SectionHeader address="/portfolio/tokens" label="View all tokens" title="Tokens" />
					<TokenTable hasShares={false} portfolio={portfolio} />
				</section>
				<section>
					<SectionHeader address="/portfolio/pools" label="View all pools" title="Pools" />
					<PositionTable emptyText="You have no open positions." hasRanges={false} rowsPerPage={POSITION_COUNT} worths={openPositions} />
				</section>
			</div>
			<div className="flex min-w-0 flex-col gap-8">
				<QuickActions />
				<section>
					<SectionHeader address="/portfolio/activity" label="View all activity" title="Recent activity" />
					<RecentActivity />
				</section>
			</div>
		</div>
	)
}
