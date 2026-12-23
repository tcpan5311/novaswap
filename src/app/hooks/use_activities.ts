import { useEffect } from "react"
import type { Activity } from "../blockchain/activities"
import { selectAccount, selectActivities, selectIsAccountReady } from "../redux/blockchain_selectors"
import { refreshActivities } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import { useVisits } from "./use_visits"

/** Loads what the account has done in a number of days on every visit, and returns null as long as nothing is known. */
export const useActivities = (days: number): Activity[] | null =>
{
	const dispatch = useAppDispatch()
	const account = useAppSelector(selectAccount)
	const isReady = useAppSelector(selectIsAccountReady)
	const visits = useVisits()

	useEffect(() =>
	{
		if (isReady) dispatch(refreshActivities(days))
	}, [account, days, dispatch, isReady, visits])

	return useAppSelector(selectActivities)
}
