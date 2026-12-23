import { useMemo } from "react"
import { hasPrice } from "../blockchain/models"
import type { Pool, Route, Token } from "../blockchain/models"
import { findRoutes } from "../blockchain/routes"
import { selectTokens } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"

/** Returns the routes from one token to another through the given pools, or null as long as a token or the pools are missing. */
export const useRoutes = (sellToken: Token | null, buyToken: Token | null, pools: Pool[] | null): Route[] | null =>
{
	const tokens = useAppSelector(selectTokens)

	return useMemo(() =>
		sellToken === null || buyToken === null || pools === null
			? null
			: findRoutes(sellToken, buyToken, tokens, pools.filter(hasPrice)), [buyToken, pools, sellToken, tokens])
}
