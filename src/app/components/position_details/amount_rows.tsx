import type { ReactNode } from "react"
import type { TokenPair } from "../../blockchain/models"
import type { TokenAmounts } from "../../math/liquidity_math"
import { formatAmount } from "../../utils/formatting"

interface AmountRowsProps {
	pair: TokenPair
	amounts: TokenAmounts
}

/** Shows the amounts of both tokens of a pair below each other. */
export const AmountRows = ({ pair: { token0, token1 }, amounts: { amount0, amount1 } }: AmountRowsProps): ReactNode =>
	<dl className="mt-2.5 grid grid-cols-2 font-bold text-purple-600">
		<dt>{token0.symbol}</dt>
		<dd className="text-right">{formatAmount(amount0, token0.decimals)}</dd>
		<dt>{token1.symbol}</dt>
		<dd className="text-right">{formatAmount(amount1, token1.decimals)}</dd>
	</dl>
