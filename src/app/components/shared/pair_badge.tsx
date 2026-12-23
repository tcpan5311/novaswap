import { AvatarGroup } from "primereact/avatargroup"
import type { ReactNode } from "react"
import type { TokenPair } from "../../blockchain/models"
import { TokenBadge } from "./token_badge"

/** Shows the marks of both tokens of a pair, which overlap a little. */
export const PairBadge = ({ pair: { token0, token1 } }: { pair: TokenPair }): ReactNode =>
	<AvatarGroup>
		<TokenBadge symbol={token0.symbol} />
		<TokenBadge symbol={token1.symbol} />
	</AvatarGroup>
