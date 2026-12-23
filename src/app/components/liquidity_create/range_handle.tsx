import type { ReactNode } from "react"
import { DefaultZIndexes, ZIndexLayer, usePlotArea, useYAxisInverseScale, useYAxisScale } from "recharts"
import { formatPrice } from "../../utils/formatting"

const WIDTH = 40
const HEIGHT = 10
const LABEL_DIGITS = 8
const LABEL_INDENT = 5

interface RangeHandleProps {
	title: string
	titleDistance: number
	price: number
	onDrag: (price: number) => void
}

/** Shows the handle of a price limit, which follows the pointer while the user drags it. */
export const RangeHandle = ({ title, titleDistance, price, onDrag }: RangeHandleProps): ReactNode =>
{
	const plot = usePlotArea()
	const getPosition = useYAxisScale()
	const getPrice = useYAxisInverseScale()
	if (!plot || !getPosition || !getPrice) return null

	const x = (plot.width - WIDTH) / 2
	const y = Number(getPosition(price))

	return (
		<ZIndexLayer zIndex={DefaultZIndexes.label}>
			<g className="fill-purple-800">
				<rect
					className="cursor-ns-resize touch-none"
					height={HEIGHT}
					stroke="transparent"
					strokeWidth={HEIGHT}
					width={WIDTH}
					x={x}
					y={y - HEIGHT / 2}
					onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
					onPointerMove={({ clientY, currentTarget, pointerId }) =>
					{
						if (!currentTarget.ownerSVGElement || !currentTarget.hasPointerCapture(pointerId)) return
						onDrag(Number(getPrice(clientY - currentTarget.ownerSVGElement.getBoundingClientRect().top)))
					}}
				/>
				<text className="text-2xs font-bold" x={x + LABEL_INDENT} y={y - titleDistance}>
					{title}: {formatPrice(Number(price.toPrecision(LABEL_DIGITS)))}
				</text>
			</g>
		</ZIndexLayer>
	)
}
