import Link from "next/link"
import { BreadCrumb } from "primereact/breadcrumb"
import { Card } from "primereact/card"
import type { ReactNode } from "react"
import { SettingsMenu } from "../shared/settings_menu"
import { PositionStepper } from "./position_stepper"

interface CreateFrameProps {
	title: string
	parentAddress: string
	parentLabel: string
	firstStep: string
	step: 1 | 2
	children: ReactNode
	onReturn: () => void
}

/** Shows the frame in which the user opens a position or creates a pool in two steps, with a way back to the first one. */
export const CreateFrame = ({ title, parentAddress, parentLabel, firstStep, step, children, onReturn }: CreateFrameProps): ReactNode =>
	<main className="mx-auto grid w-full max-w-[1120px] grid-cols-12 gap-4 px-4 pt-10 pb-16 sm:px-8">
		<BreadCrumb
			className="col-span-12"
			model={[
				{ label: parentLabel, template: <Link className="hover:underline" href={parentAddress}>{parentLabel}</Link> },
				{ label: title, template: <span>{title}</span> },
			]}
			separatorIcon={<span>→</span>}
		/>
		<div className="col-span-12 mt-2.5 flex items-center justify-between gap-4">
			<h1 className="text-[30px] leading-[1.55] font-heavy text-purple-800">{title}</h1>
			<SettingsMenu panelClassName="before:right-[15px]" />
		</div>
		<Card className="col-span-12 self-start lg:col-span-4">
			<PositionStepper firstStep={firstStep} step={step} onReturn={onReturn} />
		</Card>
		<div className="col-span-12 min-w-0 lg:col-span-8">{children}</div>
	</main>
