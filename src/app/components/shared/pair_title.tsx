import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { getPairLabel } from "../../utils/tokens"
import { FeeTag } from "./fee_tag"
import { PairBadge } from "./pair_badge"
import { RangeTag } from "./range_tag"

/** Shows the pair of a position with its fee and its range status. */
export const PairTitle = ({ position }: { position: Position }): ReactNode =>
	<div className="mt-2.5 flex flex-wrap items-center gap-2.5">
		<PairBadge pair={position.pair} />
		<span>{getPairLabel(position.pair)}</span>
		<FeeTag fee={position.pool.id.fee} />
		<RangeTag position={position} />
	</div>
