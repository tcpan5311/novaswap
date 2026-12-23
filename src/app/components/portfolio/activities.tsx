"use client"

import { IconHistory } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { useActivities } from "../../hooks/use_activities"
import { matchesActivity } from "../../utils/activities"
import type { ActivityGroup } from "../../utils/activities"
import { EmptyState } from "../shared/empty_state"
import { LoadingTable } from "../shared/loading_table"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { SearchField } from "../shared/search_field"
import { ActivityTable } from "./activity_table"

const ROWS_PER_PAGE = 10
const PERIODS: PillOption<string>[] = [
	{ label: "1D", value: "1" },
	{ label: "1W", value: "7" },
	{ label: "1M", value: "30" },
	{ label: "All time", value: "36500" },
]
const GROUPS: PillOption<ActivityGroup>[] = [
	{ label: "All types", value: "all" },
	{ label: "Swaps", value: "swaps" },
	{ label: "Liquidity", value: "liquidity" },
	{ label: "Transfers", value: "transfers" },
	{ label: "Limit orders", value: "orders" },
]

/** Shows everything that the user has done with the tokens and the contracts of the application. */
export const Activities = (): ReactNode =>
{
	const [days, setDays] = useState("30")
	const [group, setGroup] = useState<ActivityGroup>("all")
	const [query, setQuery] = useState("")
	const activities = useActivities(Number(days))
	const matches = useMemo(() =>
		activities === null ? [] : activities.filter((activity) => matchesActivity(activity, group, query)), [activities, group, query])

	return (
		<>
			<div className="flex flex-wrap items-center gap-x-6 gap-y-3">
				<SearchField placeholder="Search by token, address or transaction" value={query} onKeyDown={() => null} onType={setQuery} />
				<PillTabs className="" label="Period" options={PERIODS} value={days} onChoose={setDays} />
			</div>
			<div className="mt-3 mb-4 flex overflow-x-auto">
				<PillTabs className="" label="Type" options={GROUPS} value={group} onChoose={setGroup} />
			</div>
			{activities === null && <LoadingTable rowCount={8} />}
			{activities !== null && activities.length === 0 && (
				<EmptyState hint="Swaps, transfers, deposits and limit orders appear here as soon as they are confirmed." icon={<IconHistory size={26} />} title="Nothing has happened in this period">
					{null}
				</EmptyState>
			)}
			{activities !== null && activities.length > 0 && <ActivityTable activities={matches} rowsPerPage={ROWS_PER_PAGE} />}
		</>
	)
}
