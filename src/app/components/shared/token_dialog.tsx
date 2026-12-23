import { ListBox } from "primereact/listbox"
import type { ReactNode } from "react"
import type { Token } from "../../blockchain/models"
import { selectTokens } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { getTokenLabel } from "../../utils/tokens"
import { FormDialog } from "./form_dialog"

interface TokenDialogProps {
	isOpen: boolean
	onChoose: (token: Token) => void
	onClose: () => void
}

/** Shows a dialog in which the user finds and chooses a token. */
export const TokenDialog = ({ isOpen, onChoose, onClose }: TokenDialogProps): ReactNode =>
{
	const tokens = useAppSelector(selectTokens)

	return (
		<FormDialog isOpen={isOpen} title="Select a token" onClose={onClose}>
			<ListBox
				filter
				dataKey="address"
				emptyFilterMessage=" "
				emptyMessage=" "
				filterBy="name,symbol"
				filterPlaceholder="Search token"
				itemTemplate={getTokenLabel}
				listStyle={{ height: 150 }}
				optionLabel="name"
				options={tokens}
				onChange={(event) => onChoose(event.value)}
			/>
		</FormDialog>
	)
}
