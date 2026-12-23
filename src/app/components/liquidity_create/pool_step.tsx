import { IconRipple } from "@tabler/icons-react"
import { useRouter } from "next/navigation"
import { Button } from "primereact/button"
import { Card } from "primereact/card"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import type { MarketStatistics } from "../../redux/types"
import { ALL_FEES, createPoolFilter, filterPools, getDepositPage } from "../../utils/pools"
import { PoolTable } from "../liquidity/pool_table"
import { EmptyState } from "../shared/empty_state"
import { LinkButton } from "../shared/link_button"
import { SearchField } from "../shared/search_field"
import { SectionHeading } from "../shared/section_heading"

const ROWS_PER_PAGE = 6

/** Shows the first step, in which the user chooses one of the existing pools or decides to create another one. */
export const PoolStep = ({ statistics: { days, pools } }: { statistics: MarketStatistics }): ReactNode =>
{
	const router = useRouter()
	const [query, setQuery] = useState("")
	const existingPools = useMemo(() => filterPools(pools, createPoolFilter("", ALL_FEES, true)), [pools])
	const matches = useMemo(() => filterPools(existingPools, createPoolFilter(query, ALL_FEES, true)), [existingPools, query])

	return (
		<Card>
			<div className="flex flex-wrap items-start justify-between gap-4">
				<SectionHeading className="" hint="Your deposit earns a share of the fees that this pool charges." title="Choose a pool" />
				<LinkButton address="/pools/create" icon={null} label="Create pool" look="outlined" />
			</div>
			{existingPools.length === 0
				? (
					<div className="mt-5">
						<EmptyState hint="Create the first one with two tokens, a fee and a starting price." icon={<IconRipple size={26} />} title="Nobody has created a pool yet">
							{null}
						</EmptyState>
					</div>
				)
				: (
					<>
						<div className="mt-5 mb-4 flex"><SearchField placeholder="Search by token" value={query} onKeyDown={() => null} onType={setQuery} /></div>
						<PoolTable
							days={days}
							emptyText="No pool matches your search."
							pools={matches}
							renderAction={(statistics) => <Button text label="Select" onClick={() => router.push(getDepositPage(statistics))} />}
							rowsPerPage={ROWS_PER_PAGE}
							onOpen={(statistics) => router.push(getDepositPage(statistics))}
						/>
					</>
				)}
		</Card>
	)
}
