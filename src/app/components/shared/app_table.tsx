import { IconArrowDown, IconArrowUp, IconArrowsSort } from "@tabler/icons-react"
import { DataTable } from "primereact/datatable"
import type { ReactNode } from "react"

const ICON_SIZE = 16

export interface TableRow {
	id: string
}

interface AppTableProps<Row extends TableRow> {
	rows: Row[]
	rowsPerPage: number
	unit: string
	sortField: string
	emptyText: ReactNode
	children: ReactNode
	onOpen: ((row: Row) => void) | null
}

/** Returns the arrow that shows whether and in which direction a table is sorted by a column. */
const getSortIcon = (isSorted: boolean, isDescending: boolean): ReactNode =>
{
	if (!isSorted) return <IconArrowsSort className="text-gray-500" size={ICON_SIZE} />

	return isDescending ? <IconArrowDown size={ICON_SIZE} /> : <IconArrowUp size={ICON_SIZE} />
}

/** Shows rows in the table style of the application, the largest one first and on several pages when there are many of them. */
export const AppTable = <Row extends TableRow>({
	rows,
	rowsPerPage,
	unit,
	sortField,
	emptyText,
	children,
	onOpen,
}: AppTableProps<Row>): ReactNode =>
{
	const isInteractive = onOpen !== null

	return (
		<DataTable
			currentPageReportTemplate={`{first} to {last} of {totalRecords} ${unit}`}
			dataKey="id"
			defaultSortOrder={-1}
			emptyMessage={emptyText}
			paginator={rows.length > rowsPerPage}
			paginatorTemplate="CurrentPageReport PrevPageLink PageLinks NextPageLink"
			rowClassName={() => isInteractive ? "cursor-pointer" : ""}
			rows={rowsPerPage}
			sortField={sortField}
			sortIcon={({ sortOrder, sorted }) => getSortIcon(sorted === true, Number(sortOrder) < 0)}
			sortOrder={-1}
			value={rows}
			onRowClick={({ data }) =>
			{
				const row = rows.find(({ id }) => id === data.id)
				if (row && isInteractive) onOpen(row)
			}}
		>
			{children}
		</DataTable>
	)
}
