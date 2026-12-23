"use client"

import { IconRipple } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { FEE_TIERS } from "../blockchain/fee_tiers"
import { hasPrice } from "../blockchain/models"
import { useStatistics } from "../hooks/use_statistics"
import type { MarketStatistics } from "../redux/types"
import { formatShortDollars } from "../utils/formatting"
import { ALL_FEES, createPoolFilter, filterPools, getMarketTotals } from "../utils/pools"
import { LiquidityFrame } from "./liquidity/liquidity_frame"
import { PoolLinks } from "./liquidity/pool_links"
import { EmptyState } from "./shared/empty_state"
import { FilterSwitch } from "./shared/filter_switch"
import { LinkButton } from "./shared/link_button"
import { LoadingTable } from "./shared/loading_table"
import { PeriodPicker, formatPeriod } from "./shared/period_picker"
import { PillTabs } from "./shared/pill_tabs"
import type { PillOption } from "./shared/pill_tabs"
import { SearchField } from "./shared/search_field"
import { StatRow } from "./shared/stat_row"

const ROWS_PER_PAGE = 10
const FEE_OPTIONS: PillOption<string>[] = [
	{ label: "All fees", value: String(ALL_FEES) },
	...FEE_TIERS.map(({ fee, label }) => ({ label, value: String(fee) })),
]

/** Shows what all pools hold and trade together. */
const MarketStats = ({ statistics: { days, pools } }: { statistics: MarketStatistics }): ReactNode =>
{
	const { poolCount, value, volume } = getMarketTotals(pools)

	return (
		<StatRow
			stats={[
				{ label: "Total value locked", value: formatShortDollars(value), note: null },
				{ label: `${formatPeriod(days)} volume`, value: formatShortDollars(volume), note: null },
				{ label: "Active pools", value: String(poolCount), note: null },
			]}
		/>
	)
}

/** Shows the page with all pools, from which the user adds liquidity to one of them or creates another one. */
export const Pools = (): ReactNode =>
{
	const [chosenDays, setChosenDays] = useState(1)
	const [query, setQuery] = useState("")
	const [fee, setFee] = useState(String(ALL_FEES))
	const [hidesMissing, setHidesMissing] = useState(true)
	const statistics = useStatistics(chosenDays)
	const matches = useMemo(() =>
		statistics === null ? [] : filterPools(statistics.pools, createPoolFilter(query, Number(fee), hidesMissing)), [fee, hidesMissing, query, statistics])
	const isEmpty = statistics !== null && hidesMissing && !statistics.pools.some(({ pool }) => hasPrice(pool))

	return (
		<LiquidityFrame hint="Browse all pools, add liquidity to one of them or create your own." title="Pools">
			{statistics !== null && <div className="mt-6"><MarketStats statistics={statistics} /></div>}
			<div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
				<SearchField placeholder="Search by token" value={query} onKeyDown={() => null} onType={setQuery} />
				<PeriodPicker onChoose={setChosenDays} />
			</div>
			<div className="mt-3 mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<PillTabs className="" label="Fee tier" options={FEE_OPTIONS} value={fee} onChoose={setFee} />
				<FilterSwitch isOn={hidesMissing} label="Hide pools that do not exist yet" onSwitch={setHidesMissing} />
			</div>
			{statistics === null && <LoadingTable rowCount={5} />}
			{isEmpty && (
				<EmptyState hint="Choose two tokens, a fee and a price, and make the first deposit." icon={<IconRipple size={26} />} title="Nobody has created a pool yet">
					<LinkButton address="/pools/create" icon={null} label="Create the first pool" look="filled" />
				</EmptyState>
			)}
			{statistics !== null && !isEmpty && (
				<PoolLinks days={statistics.days} emptyText="No pool matches your search." pools={matches} rowsPerPage={ROWS_PER_PAGE} />
			)}
		</LiquidityFrame>
	)
}
