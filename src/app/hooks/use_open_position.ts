import { useRouter } from "next/navigation"
import { useEffect } from "react"
import type { Position } from "../blockchain/models"
import { signPositionLink } from "../redux/blockchain_thunks"
import { useAppDispatch } from "../redux/store"

const DETAILS_ADDRESS = "/positions/details"

/** Returns an action that opens the page of a position through a signed link, for which the page is loaded in advance. */
export const useOpenPosition = (): ((position: Position) => Promise<void>) =>
{
	const dispatch = useAppDispatch()
	const router = useRouter()

	useEffect(() => router.prefetch(DETAILS_ADDRESS), [router])

	return async (position) =>
	{
		const action = await dispatch(signPositionLink(position))
		if (signPositionLink.fulfilled.match(action)) router.push(`${DETAILS_ADDRESS}?token=${action.payload}`)
	}
}
