import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { createDepositRequest } from "../../blockchain/liquidity"
import type { Position, Token } from "../../blockchain/models"
import { EMPTY_DEPOSIT, createDepositForm, createDepositTarget, getDeposit, getDepositObstacle, getDepositSlippage } from "../../forms/deposit_form"
import { selectBalances, selectSettings } from "../../redux/blockchain_selectors"
import { extendPosition } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { ActionButton } from "../shared/action_button"
import { DepositFields } from "../shared/deposit_fields"
import { PairTitle } from "../shared/pair_title"
import { AmountRows } from "./amount_rows"

interface AddFormProps {
	position: Position
	onDone: () => void
}

/** Returns the symbol of a token. */
const getSymbol = (token: Token): string =>
	token.symbol

/** Shows the form for adding liquidity to a position. */
export const AddForm = ({ position, onDone }: AddFormProps): ReactNode =>
{
	const { amounts, pair, pool, range, tokenId } = position
	const dispatch = useAppDispatch()
	const balances = useAppSelector(selectBalances)
	const settings = useAppSelector(selectSettings)
	const [form, setForm] = useState(EMPTY_DEPOSIT)

	const target = useMemo(() => createDepositTarget(pair, pool.id.fee, range, pool.sqrtRatioX96), [pair, pool, range])
	const deposit = useMemo(() => getDeposit(form, target), [form, target])
	const obstacle = getDepositObstacle(target, deposit, balances)

	return (
		<>
			<PairTitle position={position} />
			<DepositFields
				deposit={deposit}
				form={form}
				getLabel={getSymbol}
				target={target}
				onType={(side, text) => setForm(createDepositForm(side, text))}
			/>
			<AmountRows amounts={amounts} pair={pair} />
			<ActionButton
				className="mt-[5%]"
				isEnabled={obstacle === ""}
				label={obstacle === "" ? "Add Liquidity" : obstacle}
				onClick={() =>
				{
					const request = createDepositRequest(pair, pool.id.fee, range, deposit, pool.sqrtRatioX96, getDepositSlippage(settings, target))
					dispatch(extendPosition({ tokenId, request })).unwrap().then(onDone).catch(() => null)
				}}
			/>
		</>
	)
}
