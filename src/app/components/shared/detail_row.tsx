import type { ReactNode } from "react"

interface DetailRowProps {
	name: string
	children: ReactNode
}

/** Shows one fact with its name on the left side. */
export const DetailRow = ({ name, children }: DetailRowProps): ReactNode =>
	<div className="flex justify-between gap-4">
		<dt className="shrink-0 text-gray-600">{name}</dt>
		<dd className="min-w-0 text-right break-words">{children}</dd>
	</div>
