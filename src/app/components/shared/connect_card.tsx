import { IconComet } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { selectConnection } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { ConnectButton } from "./connect_button"
import { EmptyState } from "./empty_state"
import { TableSkeleton } from "./table_skeleton"

const SKELETON_ROWS = 3

interface ConnectCardProps {
	title: string
	hint: string
}

/** Asks the user to connect a wallet before anything about the account can be shown, unless an earlier connection is still being restored. */
export const ConnectCard = ({ title, hint }: ConnectCardProps): ReactNode =>
	useAppSelector(selectConnection) === "restoring"
		? <TableSkeleton rowCount={SKELETON_ROWS} />
		: (
			<EmptyState hint={hint} icon={<IconComet size={28} />} title={title}>
				<ConnectButton />
			</EmptyState>
		)
