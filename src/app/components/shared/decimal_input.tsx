import { InputText } from "primereact/inputtext"
import type { ReactNode } from "react"
import { isDecimalText } from "../../utils/formatting"

interface DecimalInputProps {
	label: string
	value: string
	maxDecimals: number
	placeholder: string
	className: string
	autoFocus: boolean
	onType: (text: string) => void
	onLeave: () => void
}

/** Shows a field that accepts nothing but a number with a limited number of decimals. */
export const DecimalInput = ({ label, value, maxDecimals, placeholder, className, autoFocus, onType, onLeave }: DecimalInputProps): ReactNode =>
	<InputText
		aria-label={label}
		autoComplete="off"
		autoFocus={autoFocus}
		inputMode="decimal"
		placeholder={placeholder}
		pt={{ root: { className } }}
		value={value}
		onBlur={onLeave}
		onChange={(event) =>
		{
			const text = event.target.value.replace(",", ".")
			if (isDecimalText(text, maxDecimals)) onType(text)
		}}
	/>
