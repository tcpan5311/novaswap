"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { joinClasses } from "../../utils/class_names"

export interface LinkTab {
	address: string
	label: string
}

interface LinkTabsProps {
	label: string
	tabs: LinkTab[]
}

/** Shows links between pages that belong together, with a line below the current one. */
export const LinkTabs = ({ label, tabs }: LinkTabsProps): ReactNode =>
{
	const currentAddress = usePathname()

	return (
		<div className="mt-6 border-b border-gray-300">
			<nav aria-label={label} className="flex gap-6 overflow-x-auto scrollbar-none">
				{tabs.map(({ address, label: title }) => (
					<Link
						key={address}
						aria-current={address === currentAddress ? "page" : false}
						className={joinClasses(
							"border-b-[3px] px-0.5 pb-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600",
							address === currentAddress ? "border-purple-600 font-semibold text-purple-600" : "border-transparent text-gray-700 hover:text-purple-600",
						)}
						href={address}
					>
						{title}
					</Link>
				))}
			</nav>
		</div>
	)
}
