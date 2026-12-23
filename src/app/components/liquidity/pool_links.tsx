import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { hasPrice } from "../../blockchain/models"
import type { PoolStatistics } from "../../blockchain/pool_statistics"
import { getDepositPage } from "../../utils/pools"
import { LinkButton } from "../shared/link_button"
import { PoolTable } from "./pool_table"

interface PoolLinksProps {
	pools: PoolStatistics[]
	days: number
	rowsPerPage: number
	emptyText: string
}

/** Shows pools as a table in which every row leads to the page for adding liquidity, or for creating the pool when it does not exist yet. */
export const PoolLinks = ({ pools, days, rowsPerPage, emptyText }: PoolLinksProps): ReactNode =>
{
	const router = useRouter()

	return (
		<PoolTable
			days={days}
			emptyText={emptyText}
			pools={pools}
			renderAction={(statistics) => (
				<LinkButton address={getDepositPage(statistics)} icon={null} label={hasPrice(statistics.pool) ? "Add liquidity" : "Create pool"} look="text" />
			)}
			rowsPerPage={rowsPerPage}
			onOpen={(statistics) => router.push(getDepositPage(statistics))}
		/>
	)
}
