import { useMemo } from "react"
import type { ReactNode } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { PricePoint } from "../../blockchain/models"
import { formatAxisPrice, formatPrice } from "../../utils/formatting"

const SPACE_BELOW = 0.5
const SPACE_ABOVE = 1.5

interface ChartMargin {
	top: number
	right: number
	bottom: number
	left: number
}

interface PriceChartProps {
	points: PricePoint[] | null
	margin: ChartMargin
	hasDots: boolean
	children: ReactNode
}

/** Shows how the price of a pool has developed, or a message when the pool has no history. */
export const PriceChart = ({ points, margin, hasDots, children }: PriceChartProps): ReactNode =>
{
	const domain = useMemo(() =>
	{
		const prices = points === null ? [] : points.map(({ price }) => price)

		return [Math.min(...prices) * SPACE_BELOW, Math.max(...prices) * SPACE_ABOVE]
	}, [points])

	if (points === null) return null
	if (points.length === 0) return <p className="flex size-full items-center justify-center text-lg font-semibold text-negative">Oracle price is not available</p>

	return (
		<ResponsiveContainer className="select-none [&_*]:outline-none" height="100%" width="100%">
			<LineChart data={points} margin={margin}>
				<CartesianGrid strokeDasharray="3 3" />
				<XAxis dataKey="date" />
				<YAxis domain={domain} tickFormatter={formatAxisPrice} />
				<Tooltip formatter={(price) => formatPrice(Number(price))} />
				{children}
				<Line
					dataKey="price"
					dot={hasDots}
					isAnimationActive={false}
					name="Price"
					stroke="var(--color-purple-600)"
					strokeWidth={3}
					type="monotone"
				/>
			</LineChart>
		</ResponsiveContainer>
	)
}
