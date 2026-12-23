import type { UnknownAction } from "@reduxjs/toolkit"
import { IconArrowsExchange } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { SelectButton } from "primereact/selectbutton"
import type { SelectButtonPassThroughMethodOptions } from "primereact/selectbutton"
import type { Dispatch, ReactNode } from "react"
import { getMarginSign, getPriceUnit, marginChosen, priceInverted, priceTyped } from "../../forms/limit_form"
import type { LimitForm } from "../../forms/limit_form"
import { PRICE_DECIMALS } from "../../math/price_math"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import { formatPrice } from "../../utils/formatting"
import { DecimalInput } from "../shared/decimal_input"

const MARGINS = [0, 1, 5, 10]

/** Styles the distance to the market price as a small pill, which is filled when it is selected. */
const styleMargin = ({ context }: SelectButtonPassThroughMethodOptions): { className: string } =>
	({
		className: joinClasses(
			"flex h-[30px] grow basis-0 cursor-pointer items-center justify-center rounded-full text-xs leading-none font-semibold select-none",
			"focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600",
			context.selected ? "bg-purple-600 text-white" : "bg-purple-600/10 text-purple-600 hover:bg-purple-600/12",
		),
	})

const MARGIN_STYLE = {
	root: { className: "mt-2.5 flex gap-2.5" },
	button: styleMargin,
}

interface LimitPriceProps {
	form: LimitForm
	text: string
	marketPrice: number | null
	update: Dispatch<UnknownAction>
}

/** Shows the price at which a limit order is filled, typed by the user or at a chosen distance to the market price. */
export const LimitPrice = ({ form, text, marketPrice, update }: LimitPriceProps): ReactNode =>
{
	const { margin, shownToken } = form
	const unit = getPriceUnit(form)
	const sign = getMarginSign(form, shownToken) === 1 ? "+" : "-"

	return (
		<div>
			<div className="mb-[5px] flex h-7 items-center justify-between">
				<p className="text-lg leading-[1.2]">{shownToken === null ? "Limit price" : `When 1 ${shownToken.symbol} is worth`}</p>
				{shownToken !== null && (
					<Button text aria-label="Show the price of the other token" icon={<IconArrowsExchange size={20} />} size="small" onClick={() => update(priceInverted())} />
				)}
			</div>
			<div className="relative">
				<DecimalInput
					autoFocus={false}
					className={joinClasses(FIELD_FRAME, "h-[60px] pr-[100px] pl-5 text-xl")}
					label="Limit price"
					maxDecimals={PRICE_DECIMALS}
					placeholder="0"
					value={text}
					onLeave={() => null}
					onType={(nextText) => update(priceTyped(nextText))}
				/>
				{unit !== null && <span className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-gray-600">{unit.symbol}</span>}
			</div>
			<SelectButton
				allowEmpty={false}
				aria-label="Distance to the market price"
				options={MARGINS.map((percent) => ({ label: percent === 0 ? "Market" : `${sign}${percent}%`, value: percent }))}
				pt={MARGIN_STYLE}
				value={margin}
				onChange={(event) => update(marginChosen(event.value))}
			/>
			{marketPrice !== null && unit !== null && <p className="mt-2 text-xs text-gray-600">Market price: {formatPrice(marketPrice)} {unit.symbol}</p>}
		</div>
	)
}
