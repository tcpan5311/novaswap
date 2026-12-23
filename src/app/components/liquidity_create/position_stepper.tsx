import { IconCheck } from "@tabler/icons-react"
import type { MenuItem, MenuItemOptions } from "primereact/menuitem"
import { Steps } from "primereact/steps"
import type { ReactNode } from "react"
import { joinClasses } from "../../utils/class_names"

interface PositionStepperProps {
	firstStep: string
	step: 1 | 2
	onReturn: () => void
}

/** Shows one step with its mark, its name and what it is about. */
const StepContent = ({ number, title, hint, isDone, onOpen }: {
	number: number
	title: string
	hint: string
	isDone: boolean
	onOpen: MenuItemOptions["onClick"]
}): ReactNode =>
	<button className="flex cursor-pointer gap-3 text-left" type="button" onClick={onOpen}>
		<span
			className={joinClasses(
				"flex size-[42px] shrink-0 items-center justify-center rounded-full border-2 border-purple-600 font-bold",
				isDone ? "bg-purple-600 text-white" : "bg-gray-200 text-gray-700",
			)}
		>
			{isDone ? <IconCheck size={26} stroke={4} /> : number}
		</span>
		<span className="leading-none">
			<span className="block font-medium">{title}</span>
			<span className="mt-[5px] block text-sm leading-none text-gray-600">{hint}</span>
		</span>
	</button>

/** Creates the menu entry of a step. */
const createStep = (number: number, title: string, hint: string, isDone: boolean): MenuItem =>
	({
		label: title,
		template: (_, { onClick }) =>
			<StepContent hint={hint} isDone={isDone} number={number} title={title} onOpen={onClick} />,
	})

/** Shows how far the user has come with a new position, where the first step leads back to its beginning. */
export const PositionStepper = ({ firstStep, step, onReturn }: PositionStepperProps): ReactNode =>
	<>
		<Steps
			activeIndex={step - 1}
			model={[
				createStep(1, "Step 1", firstStep, true),
				createStep(2, "Step 2", "Set price range and deposit amount", step === 2),
			]}
			readOnly={false}
			onSelect={(event) => event.index === 0 && onReturn()}
		/>
		{step === 2 && <p className="mt-4">You are all set to add a new position!</p>}
	</>
