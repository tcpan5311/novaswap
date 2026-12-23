import { FEE_TIERS } from "../blockchain/fee_tiers"
import type { Route } from "../blockchain/models"
import { formatPercent } from "./formatting"

const FEE_PER_PERCENT = 10_000

/** Writes the fee of a pool as a percentage. */
export const formatFee = (fee: number): string =>
{
	const tier = FEE_TIERS.find((candidate) => candidate.fee === fee)

	return tier ? tier.label : formatPercent(fee / FEE_PER_PERCENT)
}

/** Writes the tokens of a route with the fee of the pool between every two of them. */
export const formatRoute = ({ tokens, pools }: Route): string =>
	tokens.map(({ symbol }, index) => index === 0 ? symbol : `→ ${formatFee(pools[index - 1].id.fee)} → ${symbol}`).join(" ")
