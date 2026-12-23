import type { ReactNode } from "react"

interface PageFrameProps {
	title: string
	hint: string
	actions: ReactNode
	children: ReactNode
}

/** Shows the frame of a page with its title, a line that explains it and the actions that belong to it. */
export const PageFrame = ({ title, hint, actions, children }: PageFrameProps): ReactNode =>
	<main className="mx-auto w-full max-w-[1120px] px-4 pt-10 pb-16 sm:px-8">
		<div className="flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 className="text-[30px] leading-tight font-heavy text-purple-800">{title}</h1>
				<p className="mt-1.5 text-gray-700">{hint}</p>
			</div>
			{actions}
		</div>
		{children}
	</main>
