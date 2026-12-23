import { IconArrowsExchange, IconClockDollar, IconSend, IconStack2 } from "@tabler/icons-react"
import type { Icon } from "@tabler/icons-react"
import Link from "next/link"
import type { ReactNode } from "react"

const ICON_SIZE = 24

interface QuickAction {
	address: string
	label: string
	ActionIcon: Icon
}

const ACTIONS: QuickAction[] = [
	{ address: "/", label: "Swap", ActionIcon: IconArrowsExchange },
	{ address: "/send", label: "Send", ActionIcon: IconSend },
	{ address: "/limit", label: "Limit order", ActionIcon: IconClockDollar },
	{ address: "/positions/create", label: "New position", ActionIcon: IconStack2 },
]

/** Shows links to what the user can do with the portfolio. */
export const QuickActions = (): ReactNode =>
	<nav aria-label="Actions" className="grid grid-cols-2 gap-3">
		{ACTIONS.map(({ ActionIcon, address, label }) => (
			<Link
				key={address}
				className="flex flex-col gap-3 rounded-xl bg-purple-50 p-4 font-semibold text-purple-800 hover:bg-purple-100/60 focus-visible:outline-2 focus-visible:outline-purple-600"
				href={address}
			>
				<ActionIcon className="text-purple-600" size={ICON_SIZE} />
				{label}
			</Link>
		))}
	</nav>
