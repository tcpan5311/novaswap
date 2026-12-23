"use client"

import { IconStack2 } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { isEmptyPosition } from "../../blockchain/positions"
import { useMarketPools } from "../../hooks/use_market_pools"
import { usePortfolio } from "../../hooks/use_portfolio"
import { collectAllFees } from "../../redux/blockchain_thunks"
import { useAppDispatch } from "../../redux/store"
import { formatDollars } from "../../utils/formatting"
import type { Portfolio, PositionWorth } from "../../utils/portfolio"
import { isInRange, matchesFilter, matchesPair } from "../../utils/positions"
import type { RangeFilter } from "../../utils/positions"
import { LiquidityActions } from "../liquidity/liquidity_actions"
import { EmptyState } from "../shared/empty_state"
import { FilterSwitch } from "../shared/filter_switch"
import { LoadingTable } from "../shared/loading_table"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { SearchField } from "../shared/search_field"
import { StatRow } from "../shared/stat_row"
import { PositionTable } from "./position_table"

const ROWS_PER_PAGE = 10
const NO_WORTHS: PositionWorth[] = []
const FILTERS: PillOption<RangeFilter>[] = [
	{ label: "All", value: "all" },
	{ label: "In range", value: "inside" },
	{ label: "Out of range", value: "outside" },
]

/** Tells whether a position has fees that can be collected. */
const hasFees = ({ fees }: Position): boolean =>
	fees.amount0 > 0n || fees.amount1 > 0n

/** Shows what all positions are worth, with a button that collects their fees with a single confirmation. */
const PoolStats = ({ portfolio: { earnings, liquidityValue, positions } }: { portfolio: Portfolio }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const open = positions.map(({ position }) => position).filter((position) => !isEmptyPosition(position))
	const paying = open.filter(hasFees)

	return (
		<StatRow
			stats={[
				{ label: "Liquidity", value: formatDollars(liquidityValue), note: null },
				{
					label: "Fees to collect",
					value: formatDollars(earnings),
					note: paying.length === 0 ? "There are none at the moment" : <Button label="Collect all fees" onClick={() => dispatch(collectAllFees(paying))} />,
				},
				{ label: "Open positions", value: String(open.length), note: `${open.filter(isInRange).length} in range` },
			]}
		/>
	)
}

/** Shows all liquidity positions of the user, with filters and with the closed ones on request. */
export const OwnPools = (): ReactNode =>
{
	const portfolio = usePortfolio(useMarketPools(null))
	const [query, setQuery] = useState("")
	const [filter, setFilter] = useState<RangeFilter>("all")
	const [showsClosed, setShowsClosed] = useState(false)
	const worths = portfolio === null ? NO_WORTHS : portfolio.positions
	const shownWorths = useMemo(() =>
		worths.filter(({ position }) => showsClosed || !isEmptyPosition(position)), [showsClosed, worths])
	const matches = useMemo(() =>
		shownWorths.filter(({ position }) => matchesPair(position.pair, query) && matchesFilter(position, filter)), [filter, query, shownWorths])
	if (portfolio === null) return <LoadingTable rowCount={5} />
	if (worths.length === 0) {
		return (
			<EmptyState hint="Add liquidity to a pool, or create your own, and earn a share of its fees." icon={<IconStack2 size={26} />} title="You have no positions yet">
				<LiquidityActions />
			</EmptyState>
		)
	}

	return (
		<>
			<PoolStats portfolio={portfolio} />
			<div className="mt-6 mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
				<SearchField placeholder="Search by token" value={query} onKeyDown={() => null} onType={setQuery} />
				<PillTabs className="" label="Range" options={FILTERS} value={filter} onChoose={setFilter} />
				<FilterSwitch isOn={showsClosed} label="Show closed positions" onSwitch={setShowsClosed} />
			</div>
			<PositionTable hasRanges emptyText="No position matches your search." rowsPerPage={ROWS_PER_PAGE} worths={matches} />
		</>
	)
}
