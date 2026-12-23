import { useEffect } from "react"
import type { Pool, TokenPair } from "../blockchain/models"
import { selectDeployment } from "../redux/blockchain_selectors"
import { refreshMarketPools } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import { useKnownPools } from "./use_known_pools"

/** Loads all pools at first and whenever another pair is chosen, because a route may lead through any of them, and returns null until they are known. */
export const useMarketPools = (pair: TokenPair | null): Pool[] | null =>
{
	const dispatch = useAppDispatch()
	const deployment = useAppSelector(selectDeployment)
	const pools = useKnownPools()

	useEffect(() =>
	{
		if (deployment !== null) dispatch(refreshMarketPools())
	}, [deployment, dispatch, pair])

	return pools
}
