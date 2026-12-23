import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { getRangePlace } from "../../utils/positions"

const RANGE_START = 25
const RANGE_WIDTH = 50

/** Shows where the current price lies in relation to the range of a position, which is the coloured half in the middle. */
export const RangeBar = ({ position }: { position: Position }): ReactNode =>
{
	const place = getRangePlace(position)

	return (
		<span aria-hidden="true" className="relative block h-1.5 w-full rounded-full bg-gray-200">
			<span className="absolute inset-y-0 rounded-full bg-purple-600/40" style={{ left: `${RANGE_START}%`, width: `${RANGE_WIDTH}%` }} />
			<span
				className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-purple-600"
				style={{ left: `${RANGE_START + place * RANGE_WIDTH}%` }}
			/>
		</span>
	)
}
