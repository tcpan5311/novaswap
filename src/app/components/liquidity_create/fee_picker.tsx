import { IconChevronDown } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { Card } from "primereact/card"
import { SelectButton } from "primereact/selectbutton"
import type { SelectButtonPassThroughMethodOptions } from "primereact/selectbutton"
import { useState } from "react"
import type { ReactNode } from "react"
import { FEE_TIERS } from "../../blockchain/fee_tiers"
import type { FeeTier } from "../../blockchain/fee_tiers"
import { joinClasses } from "../../utils/class_names"

const CARD_STYLE = { root: { className: "mt-5 rounded-lg border border-gray-300 bg-white p-4 shadow-sm" } }

/** Styles a fee tier as a small card, which is tinted when it is selected. */
const styleFeeTier = ({ context }: SelectButtonPassThroughMethodOptions): { className: string } =>
	({
		className: joinClasses(
			"flex cursor-pointer flex-col items-center rounded-lg border p-2.5 text-center focus-visible:outline-2 focus-visible:outline-purple-600",
			context.selected ? "border-purple-600 bg-purple-50" : "border-gray-300 bg-white hover:border-purple-600",
		),
	})

const PICKER_STYLE = {
	root: { className: "mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" },
	button: styleFeeTier,
}

interface FeeOption extends FeeTier {
	status: string
}

interface FeePickerProps {
	fee: number | null
	getStatus: (fee: number) => string
	onChoose: (fee: number) => void
}

/** Shows the fee of a tier, the pairs that it suits and whether its pool has been created already. */
const FeeTierContent = ({ label, description, status }: FeeOption): ReactNode =>
	<>
		<p className="text-sm font-bold text-purple-800">{label}</p>
		<p className="mt-1 text-xs">{description}</p>
		{status !== "" && <p className="mt-auto pt-2 text-xs font-semibold text-purple-600">{status}</p>}
	</>

/** Shows the fee tiers with the state of their pools, which the user can fold away. */
export const FeePicker = ({ fee, getStatus, onChoose }: FeePickerProps): ReactNode =>
{
	const [isOpen, setIsOpen] = useState(true)

	return (
		<>
			<Card pt={CARD_STYLE}>
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<p className="font-semibold text-purple-800">Select fee tier</p>
						<p className="text-sm text-gray-600">The % you earn in fees</p>
					</div>
					<Button aria-expanded={isOpen} icon={<IconChevronDown size={16} />} iconPos="right" label="More" onClick={() => setIsOpen(!isOpen)} />
				</div>
			</Card>
			{isOpen && (
				<SelectButton
					allowEmpty={false}
					aria-label="Fee tier"
					itemTemplate={FeeTierContent}
					optionLabel="label"
					options={FEE_TIERS.map((tier) => ({ ...tier, status: getStatus(tier.fee) }))}
					optionValue="fee"
					pt={PICKER_STYLE}
					value={fee}
					onChange={(event) => onChoose(event.value)}
				/>
			)}
		</>
	)
}
