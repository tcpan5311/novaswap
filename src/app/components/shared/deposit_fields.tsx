import type { ReactNode } from "react"
import type { Token } from "../../blockchain/models"
import { getDepositText, getDepositToken, isSideNeeded } from "../../forms/deposit_form"
import type { DepositForm, DepositTarget } from "../../forms/deposit_form"
import type { PairSide, TokenAmounts } from "../../math/liquidity_math"
import { selectBalances } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { formatAmount } from "../../utils/formatting"
import { getBalance } from "../../utils/tokens"
import { AmountField } from "./amount_field"
import { TokenBadge } from "./token_badge"

const SIDES: PairSide[] = ["token0", "token1"]

interface DepositFieldsProps {
	form: DepositForm
	target: DepositTarget
	deposit: TokenAmounts
	getLabel: (token: Token) => string
	onType: (side: PairSide, text: string) => void
}

/** Shows a field for every token that a deposit needs, where typing one amount fills in the other. */
export const DepositFields = ({ form, target, deposit, getLabel, onType }: DepositFieldsProps): ReactNode =>
{
	const balances = useAppSelector(selectBalances)

	return SIDES.filter((side) => isSideNeeded(target, side)).map((side) =>
	{
		const token = getDepositToken(target, side)

		return (
			<div key={side} className="mt-5">
				<AmountField
					className="h-[100px]"
					label={`Amount of ${token.symbol}`}
					maxDecimals={token.decimals}
					value={getDepositText(form, target, deposit, side)}
					onType={(text) => onType(side, text)}
				>
					<div className="flex items-center gap-4 text-gray-600">
						<span>{getLabel(token)}</span>
						<TokenBadge symbol={token.symbol} />
					</div>
					<p className="mt-[5px] text-sm text-gray-600">{formatAmount(getBalance(balances, token), token.decimals)} {token.symbol}</p>
				</AmountField>
			</div>
		)
	})
}
