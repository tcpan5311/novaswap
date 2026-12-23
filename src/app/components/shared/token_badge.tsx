import { IconCurrencyDollar, IconCurrencyEthereum } from "@tabler/icons-react"
import { Avatar } from "primereact/avatar"
import type { ReactNode } from "react"
import { getTokenColor } from "../../utils/tokens"

const ICON_SIZE = 20
const MARKS = new Map([["ETH", <IconCurrencyEthereum key="ETH" size={ICON_SIZE} />], ["USDC", <IconCurrencyDollar key="USDC" size={ICON_SIZE} />]])

/** Shows the round mark of a token in its colour, which is a sign for well known currencies and the first letter for all others. */
export const TokenBadge = ({ symbol }: { symbol: string }): ReactNode =>
{
	const mark = MARKS.get(symbol)

	return (
		<Avatar
			aria-hidden="true"
			icon={mark ? mark : null}
			label={mark ? "" : symbol.slice(0, 1)}
			style={{ backgroundColor: getTokenColor(symbol) }}
		/>
	)
}
