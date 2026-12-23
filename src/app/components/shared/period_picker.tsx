import { useState } from "react"
import type { ReactNode } from "react"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import { DecimalInput } from "./decimal_input"
import { PillTabs } from "./pill_tabs"
import type { PillOption } from "./pill_tabs"

type Period = "day" | "week" | "month" | "year" | "custom"

const FIRST_CUSTOM_DAYS = 3
const MOST_DAYS = 3650
const DAYS: Record<Period, number> = { day: 1, week: 7, month: 30, year: 365, custom: FIRST_CUSTOM_DAYS }
const PERIODS: PillOption<Period>[] = [
	{ label: "1D", value: "day" },
	{ label: "1W", value: "week" },
	{ label: "1M", value: "month" },
	{ label: "1Y", value: "year" },
	{ label: "Custom", value: "custom" },
]

/** Writes a number of days like the choice that stands for it. */
export const formatPeriod = (days: number): string =>
{
	const match = PERIODS.find(({ value }) => value !== "custom" && DAYS[value] === days)

	return match ? match.label : `${days}D`
}

/** Shows the choice of the period for which the volume counts, with a field for any other number of days. */
export const PeriodPicker = ({ onChoose }: { onChoose: (days: number) => void }): ReactNode =>
{
	const [period, setPeriod] = useState<Period>("day")
	const [text, setText] = useState(String(FIRST_CUSTOM_DAYS))

	return (
		<div className="flex flex-wrap items-center gap-2.5">
			{period === "custom" && (
				<label className="flex items-center gap-2 text-sm text-gray-600">
					<DecimalInput
						autoFocus
						className={joinClasses(FIELD_FRAME, "h-9 w-[70px]! px-3 text-right text-sm text-black")}
						label="Number of days"
						maxDecimals={0}
						placeholder="0"
						value={text}
						onLeave={() => null}
						onType={(nextText) =>
						{
							if (Number(nextText) > MOST_DAYS) return
							setText(nextText)
							if (Number(nextText) > 0) onChoose(Number(nextText))
						}}
					/>
					days
				</label>
			)}
			<PillTabs
				className=""
				label="Period of the volume"
				options={PERIODS}
				value={period}
				onChoose={(nextPeriod) =>
				{
					setPeriod(nextPeriod)
					setText(String(FIRST_CUSTOM_DAYS))
					onChoose(DAYS[nextPeriod])
				}}
			/>
		</div>
	)
}
