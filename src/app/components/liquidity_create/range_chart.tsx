import type { ReactNode } from "react"
import { ReferenceArea, ReferenceLine } from "recharts"
import type { PricePoint } from "../../blockchain/models"
import type { PriceBound, PriceRange } from "../../forms/price_range"
import { PriceChart } from "../shared/price_chart"
import { RangeHandle } from "./range_handle"

const MARGIN = { top: 5, right: 5, bottom: 5, left: 5 }

interface RangeChartProps {
	points: PricePoint[] | null
	range: PriceRange | null
	onDrag: (bound: PriceBound, price: number) => void
}

/** Shows the limits of a custom range as lines with handles. */
const RangeLimits = ({ range, onDrag }: { range: PriceRange, onDrag: RangeChartProps["onDrag"] }): ReactNode =>
{
	const min = Number(range.min)
	const max = Number(range.max)

	return (
		<>
			<ReferenceArea fill="var(--color-purple-600)" fillOpacity={0.1} y1={min} y2={max} />
			<ReferenceLine stroke="red" strokeWidth={5} y={min} />
			<ReferenceLine stroke="green" strokeWidth={5} y={max} />
			<RangeHandle price={min} title="Min" titleDistance={10} onDrag={(price) => onDrag("min", price)} />
			<RangeHandle price={max} title="Max" titleDistance={15} onDrag={(price) => onDrag("max", price)} />
		</>
	)
}

/** Shows the price history with the range of a position, whose limits can be dragged unless it is the full range. */
export const RangeChart = ({ points, range, onDrag }: RangeChartProps): ReactNode =>
	<div className="h-[300px]">
		<PriceChart hasDots margin={MARGIN} points={points}>
			{range === null ? <ReferenceArea fill="var(--color-purple-600)" fillOpacity={0.1} /> : <RangeLimits range={range} onDrag={onDrag} />}
		</PriceChart>
	</div>
