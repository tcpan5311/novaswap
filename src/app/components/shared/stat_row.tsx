import { Card } from "primereact/card"
import type { ReactNode } from "react"

const CARD_STYLE = {
	root: { className: "rounded-xl border border-gray-300 bg-white px-6 py-5 shadow-sm" },
	content: { className: "grid gap-5 sm:grid-cols-3 sm:divide-x sm:divide-gray-300 [&>div+div]:sm:pl-6" },
}

export interface Stat {
	label: string
	value: string
	note: ReactNode
}

/** Shows a few key figures next to each other, each with its name and with room for a note or an action. */
export const StatRow = ({ stats }: { stats: Stat[] }): ReactNode =>
	<Card pt={CARD_STYLE}>
		{stats.map(({ label, note, value }) => (
			<div key={label}>
				<p className="text-sm text-gray-700">{label}</p>
				<p className="mt-1 text-2xl leading-tight font-semibold">{value}</p>
				<div className="mt-1.5 text-sm text-gray-700 empty:hidden">{note}</div>
			</div>
		))}
	</Card>
