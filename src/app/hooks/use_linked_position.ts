import { useRouter, useSearchParams } from "next/navigation"
import { useEffect } from "react"
import type { Position } from "../blockchain/models"
import { selectAccount, selectIsAccountReady, selectSelectedPosition } from "../redux/blockchain_selectors"
import { positionClosed } from "../redux/blockchain_slice"
import { openPosition } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"

const LIST_ADDRESS = "/positions"

/** Opens the position behind the link of the page, and returns to the list when the link does not lead to a position of the user. */
export const useLinkedPosition = (): Position | null =>
{
	const dispatch = useAppDispatch()
	const router = useRouter()
	const token = useSearchParams().get("token")
	const account = useAppSelector(selectAccount)
	const isReady = useAppSelector(selectIsAccountReady)

	useEffect(() =>
	{
		if (token === null) router.replace(LIST_ADDRESS)
	}, [router, token])

	useEffect(() =>
	{
		if (token === null || !isReady) return () => null

		dispatch(openPosition(token)).unwrap()
			.then((position) => position === null && router.replace(LIST_ADDRESS))
			.catch(() => router.replace(LIST_ADDRESS))

		return () =>
		{
			dispatch(positionClosed())
		}
	}, [account, dispatch, isReady, router, token])

	return useAppSelector(selectSelectedPosition)
}
