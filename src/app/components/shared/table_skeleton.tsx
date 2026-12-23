import { Skeleton } from "primereact/skeleton"
import type { ReactNode } from "react"

const COLUMNS = ["w-2/5", "w-1/6", "w-1/6"]

/** Shows the outline of a table as long as its rows are on their way, so that the page does not jump when they arrive. */
export const TableSkeleton = ({ rowCount }: { rowCount: number }): ReactNode =>
	<div aria-busy="true" aria-label="Loading" className="overflow-hidden rounded-xl border border-gray-300 bg-white shadow-sm" role="status">
		<div className="h-[45px] border-b border-gray-300 bg-purple-50" />
		{Array.from({ length: rowCount }, (_, row) => (
			<div key={row} className="flex h-[61px] items-center justify-between gap-6 border-b border-gray-200 px-6 last:border-b-0">
				{COLUMNS.map((width, column) => <Skeleton key={column} className={width} height="1rem" width="" />)}
			</div>
		))}
	</div>
