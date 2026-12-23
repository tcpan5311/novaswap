import type { ReactNode } from "react"
import type { Quote } from "../../blockchain/models"
import { getSwapLimit } from "../../blockchain/swaps"
import type { SwapRequest } from "../../blockchain/swaps"
import { formatBasisPoints, formatTokenAmount } from "../../utils/formatting"
import { formatRoute } from "../../utils/routes"
import { DetailRow } from "../shared/detail_row"

interface QuoteDetailsProps {
	request: SwapRequest
	quote: Quote
	slippage: number
	isAutomatic: boolean
}

/** Shows the limits of a swap and the routes that it takes, with the share of each one when there are several. */
export const QuoteDetails = ({ request, quote, slippage, isAutomatic }: QuoteDetailsProps): ReactNode =>
{
	const { buyToken, sellToken, side } = request
	const limit = getSwapLimit(quote, side, slippage)
	const isSplit = quote.parts.length > 1

	return (
		<dl className="mt-5 flex flex-col gap-1.5 text-sm">
			<DetailRow name="Max slippage">{isAutomatic ? "Auto " : ""}{formatBasisPoints(slippage)}</DetailRow>
			<DetailRow name={side === "sell" ? "Receive at least" : "Pay at most"}>{formatTokenAmount(limit, side === "sell" ? buyToken : sellToken)}</DetailRow>
			<DetailRow name={isSplit ? "Routes" : "Route"}>
				{quote.parts.map(({ percent, route }) => (
					<span key={formatRoute(route)} className="block">{isSplit ? `${percent}% ` : ""}{formatRoute(route)}</span>
				))}
			</DetailRow>
		</dl>
	)
}
