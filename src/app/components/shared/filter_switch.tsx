import { InputSwitch } from "primereact/inputswitch"
import { useId } from "react"
import type { ReactNode } from "react"

interface FilterSwitchProps {
	label: string
	isOn: boolean
	onSwitch: (isOn: boolean) => void
}

/** Shows a switch that turns a filter on and off. */
export const FilterSwitch = ({ label, isOn, onSwitch }: FilterSwitchProps): ReactNode =>
{
	const id = useId()

	return (
		<label className="flex cursor-pointer items-center gap-2.5 text-sm text-purple-800" htmlFor={id}>
			<InputSwitch checked={isOn} inputId={id} onChange={(event) => onSwitch(event.value === true)} />
			{label}
		</label>
	)
}
