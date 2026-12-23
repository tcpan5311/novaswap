import type { ReactNode } from "react"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import { DecimalInput } from "./decimal_input"

interface AmountFieldProps {
	label: string
	value: string
	maxDecimals: number
	className: string
	children: ReactNode
	onType: (text: string) => void
}

/** Shows a large field for a token amount with room for details of the token on its right side. */
export const AmountField = ({ label, value, maxDecimals, className, children, onType }: AmountFieldProps): ReactNode =>
	<div className="relative">
		<DecimalInput
			autoFocus={false}
			className={joinClasses(FIELD_FRAME, "pr-[200px] pl-5 text-xl", className)}
			label={label}
			maxDecimals={maxDecimals}
			placeholder="0"
			value={value}
			onLeave={() => null}
			onType={onType}
		/>
		<div className="pointer-events-none absolute inset-y-0 right-0 flex w-[200px] items-center justify-center">
			<div className="flex max-w-full flex-col items-start px-1">{children}</div>
		</div>
	</div>
