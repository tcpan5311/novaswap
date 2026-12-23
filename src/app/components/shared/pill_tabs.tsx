import { SelectButton } from "primereact/selectbutton"
import type { ReactNode } from "react"
import { joinClasses } from "../../utils/class_names"

export interface PillOption<Value extends string> {
	label: string
	value: Value
}

interface PillTabsProps<Value extends string> {
	label: string
	options: PillOption<Value>[]
	value: Value
	className: string
	onChoose: (value: Value) => void
}

/** Shows a row of pills of which exactly one is selected. */
export const PillTabs = <Value extends string>({ label, options, value, className, onChoose }: PillTabsProps<Value>): ReactNode =>
	<SelectButton
		allowEmpty={false}
		aria-label={label}
		className={joinClasses("flex gap-1 rounded-[25px] bg-purple-50 p-1", className)}
		options={options}
		value={value}
		onChange={(event) => onChoose(event.value)}
	/>
