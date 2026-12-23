import { IconPlugConnectedX } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { selectProblem } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { EmptyState } from "./empty_state"
import { TableSkeleton } from "./table_skeleton"

/** Stands in for a table until its rows arrive, or explains why they will not. */
export const LoadingTable = ({ rowCount }: { rowCount: number }): ReactNode =>
{
	const problem = useAppSelector(selectProblem)

	return problem === ""
		? <TableSkeleton rowCount={rowCount} />
		: (
			<EmptyState hint="Start the blockchain, deploy the contracts and reload this page." icon={<IconPlugConnectedX size={24} />} title={problem}>
				{null}
			</EmptyState>
		)
}
