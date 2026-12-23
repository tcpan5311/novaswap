import { Tag } from "primereact/tag"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { getRangeStatus } from "../../utils/positions"

/** Shows whether a position earns fees at the current price. */
export const RangeTag = ({ position }: { position: Position }): ReactNode =>
{
	const { label, severity } = getRangeStatus(position)

	return <Tag severity={severity} value={label} />
}
