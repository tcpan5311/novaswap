import { useEffect } from "react"
import type { Position } from "../blockchain/models"
import { selectAccount, selectIsAccountReady, selectPositions } from "../redux/blockchain_selectors"
import { refreshPositions } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"

/** Loads the positions of the account when the page opens or the account changes, and returns null as long as they are unknown. */
export const usePositions = (): Position[] | null =>
{
	const dispatch = useAppDispatch()
	const account = useAppSelector(selectAccount)
	const isReady = useAppSelector(selectIsAccountReady)

	useEffect(() =>
	{
		if (isReady) dispatch(refreshPositions())
	}, [account, dispatch, isReady])

	return useAppSelector(selectPositions)
}
