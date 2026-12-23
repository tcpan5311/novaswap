import { useEffect } from "react"
import { selectDeployment, selectStatistics } from "../redux/blockchain_selectors"
import { refreshStatistics } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import type { MarketStatistics } from "../redux/types"
import { useVisits } from "./use_visits"

/** Loads the statistics of all pools for a number of days on every visit and returns the latest ones, which may still be those of another period, or null. */
export const useStatistics = (days: number): MarketStatistics | null =>
{
	const dispatch = useAppDispatch()
	const deployment = useAppSelector(selectDeployment)
	const visits = useVisits()

	useEffect(() =>
	{
		if (deployment !== null) dispatch(refreshStatistics(days))
	}, [days, deployment, dispatch, visits])

	return useAppSelector(selectStatistics)
}
