import Link from "next/link"
import type { ReactNode } from "react"

interface SectionHeaderProps {
	title: string
	address: string
	label: string
}

/** Shows the title of a section with a link to the page that has more about it. */
export const SectionHeader = ({ title, address, label }: SectionHeaderProps): ReactNode =>
	<div className="mb-3 flex items-center justify-between gap-4">
		<h2 className="text-lg font-heavy text-purple-800">{title}</h2>
		<Link className="text-sm font-semibold text-purple-600 hover:underline" href={address}>{label}</Link>
	</div>
