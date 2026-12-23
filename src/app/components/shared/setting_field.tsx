import { IconField } from "primereact/iconfield"
import { InputIcon } from "primereact/inputicon"
import { useState } from "react"
import type { ReactNode } from "react"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import type { SettingHint } from "../../utils/trade_settings"
import { DecimalInput } from "./decimal_input"

interface SettingFieldProps {
	label: string
	explanation: string
	unit: string
	placeholder: string
	maxDecimals: number
	autoFocus: boolean
	appliedText: string
	children: ReactNode
	getHint: (text: string) => SettingHint | null
	onType: (text: string) => void
}

/** Shows the field of a setting, which returns to the value that applies when the user leaves it with one that is not allowed. */
export const SettingField = ({
	label,
	explanation,
	unit,
	placeholder,
	maxDecimals,
	autoFocus,
	appliedText,
	children,
	getHint,
	onType,
}: SettingFieldProps): ReactNode =>
{
	const [draft, setDraft] = useState<string | null>(null)
	const text = draft === null ? appliedText : draft
	const hint = getHint(text)

	return (
		<div>
			<p className="text-sm leading-[1.55rem] font-medium">{label}</p>
			<p className="mb-2 text-xs text-gray-600">{explanation}</p>
			<div className="flex items-center gap-2">
				{children}
				<IconField className="relative grow" iconPosition="right">
					<InputIcon className="absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">{unit}</InputIcon>
					<DecimalInput
						autoFocus={autoFocus}
						className={joinClasses(FIELD_FRAME, "h-9 pl-3 text-sm", unit.length === 1 ? "pr-8" : "pr-[70px]")}
						label={label}
						maxDecimals={maxDecimals}
						placeholder={placeholder}
						value={text}
						onLeave={() => setDraft(null)}
						onType={(nextText) =>
						{
							setDraft(nextText)
							onType(nextText)
						}}
					/>
				</IconField>
			</div>
			{hint !== null && (
				<p className={joinClasses("mt-1.5 text-xs", hint.severity === "error" ? "text-negative" : "text-gray-700")} role="alert">{hint.text}</p>
			)}
		</div>
	)
}
