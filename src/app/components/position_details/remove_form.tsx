import { InputNumber } from "primereact/inputnumber"
import { SelectButton } from "primereact/selectbutton"
import { useState } from "react"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { createTokenAmounts } from "../../math/liquidity_math"
import type { TokenAmounts } from "../../math/liquidity_math"
import { selectSettings } from "../../redux/blockchain_selectors"
import { reducePosition } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { AUTOMATIC_LIQUIDITY_SLIPPAGE, getAppliedSlippage } from "../../utils/trade_settings"
import { ActionButton } from "../shared/action_button"
import { PairTitle } from "../shared/pair_title"
import { AmountRows } from "./amount_rows"

const FULL_PERCENT = 100
const QUICK_CHOICES = [
	{ label: "25%", value: 25 },
	{ label: "50%", value: 50 },
	{ label: "75%", value: 75 },
	{ label: "Max", value: FULL_PERCENT },
]
const INPUT_STYLE = { input: { root: { className: "h-9 w-full text-[1.8rem] font-medium outline-none placeholder:text-gray-500" } } }
const CHOICE_STYLE = {
	root: { className: "mt-[18px] flex gap-2.5" },
	button: {
		className: "flex h-[30px] grow basis-0 cursor-pointer items-center justify-center rounded-full bg-purple-600/10 text-xs leading-none font-semibold text-purple-600 select-none hover:bg-purple-600/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600",
	},
}

interface RemoveFormProps {
	position: Position
	onDone: (percent: number) => void
}

/** Returns the part of the amounts that belongs to a percentage. */
const getShare = ({ amount0, amount1 }: TokenAmounts, percent: number): TokenAmounts =>
	createTokenAmounts(amount0 * BigInt(percent) / BigInt(FULL_PERCENT), amount1 * BigInt(percent) / BigInt(FULL_PERCENT))

/** Returns the reason why a percentage cannot be withdrawn, or an empty text when it can. */
const getPercentObstacle = (percent: number | null): string =>
{
	if (percent === null) return "Incomplete fields"

	return percent === 0 ? "Invalid percent" : ""
}

/** Shows the form for withdrawing a percentage of a position. */
export const RemoveForm = ({ position, onDone }: RemoveFormProps): ReactNode =>
{
	const dispatch = useAppDispatch()
	const slippage = getAppliedSlippage(useAppSelector(selectSettings), AUTOMATIC_LIQUIDITY_SLIPPAGE)
	const [percent, setPercent] = useState<number | null>(null)
	const obstacle = getPercentObstacle(percent)

	return (
		<>
			<PairTitle position={position} />
			<div className="mt-2.5 rounded-xl border-2 border-[#ccc] p-3">
				<label className="block text-sm font-medium text-gray-600" htmlFor="percent">Withdrawal amount</label>
				<InputNumber
					className="mt-2"
					inputId="percent"
					locale="en-US"
					max={FULL_PERCENT}
					maxFractionDigits={0}
					min={0}
					placeholder="0.00"
					pt={INPUT_STYLE}
					suffix="%"
					value={percent}
					onChange={(event) => setPercent(event.value)}
				/>
				<SelectButton
					allowEmpty={false}
					aria-label="Quick choice"
					options={QUICK_CHOICES}
					pt={CHOICE_STYLE}
					value={percent}
					onChange={(event) => setPercent(event.value)}
				/>
			</div>
			<AmountRows amounts={getShare(position.amounts, percent === null ? FULL_PERCENT : percent)} pair={position.pair} />
			<ActionButton
				className="mt-[5%]"
				isEnabled={obstacle === ""}
				label={obstacle === "" ? "Remove liquidity" : obstacle}
				onClick={() =>
				{
					if (percent !== null) dispatch(reducePosition({ position, percent, slippage })).unwrap().then(() => onDone(percent)).catch(() => null)
				}}
			/>
		</>
	)
}
