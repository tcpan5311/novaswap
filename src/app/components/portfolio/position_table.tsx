import { Column } from "primereact/column"
import { useMemo } from "react"
import type { ReactNode } from "react"
import { useOpenPosition } from "../../hooks/use_open_position"
import { formatDollars } from "../../utils/formatting"
import type { PositionWorth } from "../../utils/portfolio"
import { getPriceTexts } from "../../utils/positions"
import { AppTable } from "../shared/app_table"
import type { TableRow } from "../shared/app_table"
import { PoolName } from "../shared/pool_name"
import { RangeBar } from "../shared/range_bar"
import { RangeTag } from "../shared/range_tag"

interface PositionRow extends TableRow {
	worth: PositionWorth
	value: number
	earnings: number
}

interface PositionTableProps {
	worths: PositionWorth[]
	rowsPerPage: number
	emptyText: string
	hasRanges: boolean
}

/** Creates the row of a position, where unknown values count as zero when the table is sorted. */
const createPositionRow = (worth: PositionWorth): PositionRow =>
	({
		id: worth.position.tokenId,
		worth,
		value: worth.value === null ? 0 : worth.value,
		earnings: worth.earnings === null ? 0 : worth.earnings,
	})

/** Shows the limits of a position with the place of the current price between them. */
const PositionRange = ({ worth: { position } }: PositionRow): ReactNode =>
{
	const { max, min } = getPriceTexts(position)

	return (
		<span className="block min-w-[150px]">
			<RangeBar position={position} />
			<span className="mt-2 flex justify-between gap-3 text-sm text-gray-700">
				<span>{min}</span>
				<span>{max}</span>
			</span>
		</span>
	)
}

/** Shows positions with their value, their fees and, where there is room for it, their range, where every row leads to the page of its position. */
export const PositionTable = ({ worths, rowsPerPage, emptyText, hasRanges }: PositionTableProps): ReactNode =>
{
	const openPosition = useOpenPosition()
	const rows = useMemo(() => worths.map(createPositionRow), [worths])

	return (
		<AppTable
			emptyText={emptyText}
			rows={rows}
			rowsPerPage={rowsPerPage}
			sortField="value"
			unit="positions"
			onOpen={({ worth }) => openPosition(worth.position)}
		>
			<Column body={({ worth: { position } }: PositionRow) => <PoolName fee={position.pool.id.fee} pair={position.pair} />} header="Pool" />
			<Column body={({ worth }: PositionRow) => <RangeTag position={worth.position} />} className="hidden sm:table-cell" header="Status" />
			<Column body={PositionRange} className={hasRanges ? "hidden lg:table-cell" : "hidden"} header="Range" />
			<Column sortable align="right" body={({ worth }: PositionRow) => formatDollars(worth.value)} field="value" header="Value" />
			<Column sortable align="right" body={({ worth }: PositionRow) => formatDollars(worth.earnings)} className="hidden sm:table-cell" field="earnings" header="Fees" />
		</AppTable>
	)
}
