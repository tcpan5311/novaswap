import { IconChevronDown, IconChevronUp } from "@tabler/icons-react"
import { Button } from "primereact/button"
import type { ReactNode } from "react"
import type { Token } from "../../blockchain/models"
import { getTokenLabel } from "../../utils/tokens"

const PICKER_STYLE = {
	root: {
		className: "flex h-9 w-[262px] max-w-full cursor-pointer items-center justify-between rounded border border-gray-400 bg-white pr-[9px] pl-3 text-sm focus-visible:border-purple-600 focus-visible:outline-none",
	},
}

interface TokenPickerProps {
	token: Token | null
	onOpen: () => void
}

/** Shows the chosen token of a slot and opens the list of tokens. */
export const TokenPicker = ({ token, onOpen }: TokenPickerProps): ReactNode =>
	<Button pt={PICKER_STYLE} onClick={onOpen}>
		{token === null ? <span className="text-gray-500">Select token</span> : <span>{getTokenLabel(token)}</span>}
		<span className="text-gray-600">
			<IconChevronUp size={12} stroke={1.5} />
			<IconChevronDown size={12} stroke={1.5} />
		</span>
	</Button>
