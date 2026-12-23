import { useEffect } from "react"
import { selectAccount, selectIsAccountReady, selectOrders } from "../redux/blockchain_selectors"
import { checkLimitOrders } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"

const TIME_BETWEEN_CHECKS = 15_000

/** Checks the limit orders when the page opens or the account changes, and again and again as long as one of them waits for its price. */
export const useOrderChecks = (): void =>
{
	const dispatch = useAppDispatch()
	const account = useAppSelector(selectAccount)
	const isReady = useAppSelector(selectIsAccountReady)
	const isWaiting = useAppSelector((state) => selectOrders(state).some(({ status }) => status === "open"))

	useEffect(() =>
	{
		if (isReady) dispatch(checkLimitOrders())
	}, [account, dispatch, isReady])

	useEffect(() =>
	{
		if (!isWaiting) return () => null
		const timer = setInterval(() => dispatch(checkLimitOrders()), TIME_BETWEEN_CHECKS)

		return () => clearInterval(timer)
	}, [dispatch, isWaiting])
}
