import type { ReactNode } from "react"

interface SectionHeadingProps {
	title: string
	hint: string
	className: string
}

/** Shows the title of a section with a line that explains it. */
export const SectionHeading = ({ title, hint, className }: SectionHeadingProps): ReactNode =>
	<div className={className}>
		<h2 className="text-lg font-semibold text-purple-800">{title}</h2>
		<p className="mt-2.5 text-sm text-gray-600">{hint}</p>
	</div>
