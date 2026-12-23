import { IconCoinFilled } from "@tabler/icons-react"
import { Button } from "primereact/button"
import type { ReactNode } from "react"
import type { Token } from "../../blockchain/models"
import { getMaxDecimals } from "../../forms/swap_form"
import { selectBalances } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { formatTokenAmount } from "../../utils/formatting"
import { getTokenLabel } from "../../utils/tokens"
import { AmountField } from "../shared/amount_field"

const MAX_STYLE = {
	root: { className: "pointer-events-auto cursor-pointer font-semibold text-purple-600 hover:underline focus-visible:outline-2 focus-visible:outline-purple-600" },
}

interface SwapFieldProps {
	title: string
	text: string
	token: Token | null
	onOpen: () => void
	onType: (text: string) => void
	onMax: (() => void) | null
}

/** Shows an amount with its token and the balance of the user, who can also choose the largest amount when there is an action for it. */
export const SwapField = ({ title, text, token, onOpen, onType, onMax }: SwapFieldProps): ReactNode =>
{
	const balances = useAppSelector(selectBalances)

	return (
		<div>
			<p className="mb-[5px] text-lg leading-[1.2]">{title}</p>
			<AmountField className="h-[90px] pt-[13px] pb-11" label={title} maxDecimals={getMaxDecimals(token)} value={text} onType={onType}>
				<Button
					rounded
					className="pointer-events-auto"
					icon={<IconCoinFilled size={17} />}
					label={token === null ? "Select Token" : getTokenLabel(token)}
					onClick={onOpen}
				/>
				{token !== null && token.address in balances && (
					<div className="mt-2.5 flex max-w-full items-center gap-2 text-sm text-gray-600">
						<span className="truncate">{formatTokenAmount(balances[token.address], token)}</span>
						{onMax !== null && <Button label="Max" pt={MAX_STYLE} onClick={onMax} />}
					</div>
				)}
			</AmountField>
		</div>
	)
}
