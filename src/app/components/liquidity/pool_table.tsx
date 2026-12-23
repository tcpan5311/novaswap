import { Column } from "primereact/column"
import { useMemo } from "react"
import type { ReactNode } from "react"
import type { PoolStatistics } from "../../blockchain/pool_statistics"
import { formatPercent, formatShortDollars } from "../../utils/formatting"
import { AppTable } from "../shared/app_table"
import type { TableRow } from "../shared/app_table"
import { formatPeriod } from "../shared/period_picker"
import { PoolName } from "../shared/pool_name"

interface PoolRow extends TableRow {
	statistics: PoolStatistics
	value: number
	yearlyRate: number
	volume: number
}

interface PoolTableProps {
	pools: PoolStatistics[]
	days: number
	rowsPerPage: number
	emptyText: string
	renderAction: (statistics: PoolStatistics) => ReactNode
	onOpen: (statistics: PoolStatistics) => void
}

/** Creates the row of a pool with the numbers by which the table can be sorted. */
const createPoolRow = (statistics: PoolStatistics): PoolRow =>
	({
		id: `${statistics.pool.id.token0Address} ${statistics.pool.id.token1Address} ${statistics.pool.id.fee}`,
		statistics,
		value: statistics.value,
		yearlyRate: statistics.yearlyRate,
		volume: statistics.volume,
	})

/** Shows the value, the yearly rate and the volume of pools with an action for each of them, where everything that does not exist yet counts as zero. */
export const PoolTable = ({ pools, days, rowsPerPage, emptyText, renderAction, onOpen }: PoolTableProps): ReactNode =>
{
	const rows = useMemo(() => pools.map(createPoolRow), [pools])

	return (
		<AppTable emptyText={emptyText} rows={rows} rowsPerPage={rowsPerPage} sortField="value" unit="pools" onOpen={({ statistics }) => onOpen(statistics)}>
			<Column body={(_, { rowIndex }) => <span className="text-gray-700">{rowIndex + 1}</span>} className="hidden w-12 sm:table-cell" header="#" />
			<Column body={({ statistics: { pair, pool } }: PoolRow) => <PoolName fee={pool.id.fee} pair={pair} />} header="Pool" />
			<Column sortable align="right" body={({ value }: PoolRow) => formatShortDollars(value)} field="value" header="TVL" />
			<Column sortable align="right" body={({ yearlyRate }: PoolRow) => formatPercent(yearlyRate)} className="hidden sm:table-cell" field="yearlyRate" header="APR" />
			<Column
				sortable
				align="right"
				body={({ volume }: PoolRow) => formatShortDollars(volume)}
				className="hidden sm:table-cell"
				field="volume"
				header={`${formatPeriod(days)} volume`}
			/>
			<Column align="right" body={({ statistics }: PoolRow) => renderAction(statistics)} className="hidden w-px sm:table-cell" header="" />
		</AppTable>
	)
}
