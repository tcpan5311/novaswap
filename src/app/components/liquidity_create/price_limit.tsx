import { IconMinus, IconPlus } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { Card } from "primereact/card"
import { InputText } from "primereact/inputtext"
import type { ReactNode } from "react"
import { PRICE_DECIMALS } from "../../math/price_math"
import { DecimalInput } from "../shared/decimal_input"

const FIELD_CLASSES = "h-[60px] w-full bg-transparent text-xl outline-none"
const READ_ONLY_STYLE = { root: { className: FIELD_CLASSES } }

export interface PriceEditor {
	onType: (text: string) => void
	onLeave: () => void
	onStep: (direction: 1 | -1) => void
}

interface PriceLimitProps {
	title: string
	price: string
	unit: string
	editor: PriceEditor | null
}

/** Shows one limit of a price range, which can be changed when there is an editor for it. */
export const PriceLimit = ({ title, price, unit, editor }: PriceLimitProps): ReactNode =>
	<Card>
		<div className="flex items-center justify-between">
			<div className="min-w-0 grow">
				<p className="text-sm font-bold text-purple-800">{title}</p>
				{editor === null
					? <InputText readOnly aria-label={title} pt={READ_ONLY_STYLE} value={price} />
					: (
						<DecimalInput
							autoFocus={false}
							className={FIELD_CLASSES}
							label={title}
							maxDecimals={PRICE_DECIMALS}
							placeholder=""
							value={price}
							onLeave={editor.onLeave}
							onType={editor.onType}
						/>
					)}
				<p className="text-sm text-purple-800">{unit}</p>
			</div>
			{editor !== null && (
				<div className="flex flex-col gap-4">
					<Button rounded aria-label={`Raise ${title}`} icon={<IconPlus size={20} />} size="small" onClick={() => editor.onStep(1)} />
					<Button rounded aria-label={`Lower ${title}`} icon={<IconMinus size={20} />} size="small" onClick={() => editor.onStep(-1)} />
				</div>
			)}
		</div>
	</Card>
