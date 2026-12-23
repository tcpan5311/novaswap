import { useMemo } from "react"
import type { Pool } from "../blockchain/models"
import { selectBalances, selectDollar, selectTokens } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"
import { createPortfolio } from "../utils/portfolio"
import type { Portfolio } from "../utils/portfolio"
import { usePositions } from "./use_positions"

/** Loads the positions of the account and returns what all its holdings are worth at the prices of the given pools, or null as long as a part is unknown. */
export const usePortfolio = (pools: Pool[] | null): Portfolio | null =>
{
	const balances = useAppSelector(selectBalances)
	const dollar = useAppSelector(selectDollar)
	const tokens = useAppSelector(selectTokens)
	const positions = usePositions()

	return useMemo(() =>
	{
		const isComplete = tokens.length > 0 && tokens.every(({ address }) => address in balances)
		if (!isComplete || dollar === null || pools === null || positions === null) return null

		return createPortfolio(tokens, balances, positions, dollar, pools)
	}, [balances, dollar, pools, positions, tokens])
}
