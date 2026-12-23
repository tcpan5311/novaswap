import type { ReactNode } from "react"
import type { TokenPair } from "../../blockchain/models"
import { getPairLabel } from "../../utils/tokens"
import { FeeTag } from "./fee_tag"
import { PairBadge } from "./pair_badge"

interface PoolNameProps {
	pair: TokenPair
	fee: number
}

/** Shows which tokens a pool trades and what it charges. */
export const PoolName = ({ pair, fee }: PoolNameProps): ReactNode =>
	<span className="flex items-center gap-3">
		<PairBadge pair={pair} />
		<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
			<span className="font-semibold whitespace-nowrap">{getPairLabel(pair)}</span>
			<FeeTag fee={fee} />
		</span>
	</span>
