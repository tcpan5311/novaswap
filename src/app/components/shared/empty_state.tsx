import type { ReactNode } from "react"

interface EmptyStateProps {
	icon: ReactNode
	title: string
	hint: string
	children: ReactNode
}

/** Tells the user why there is nothing to see and offers the next step. */
export const EmptyState = ({ icon, title, hint, children }: EmptyStateProps): ReactNode =>
	<div className="flex flex-col items-center rounded-xl border border-dashed border-gray-400 px-6 py-10 text-center">
		<span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-purple-50 text-purple-600">{icon}</span>
		<p className="mt-4 text-lg font-semibold text-purple-800">{title}</p>
		<p className="mt-1 max-w-[440px] text-sm text-gray-700">{hint}</p>
		<div className="mt-5 flex flex-wrap justify-center gap-3 empty:hidden">{children}</div>
	</div>
