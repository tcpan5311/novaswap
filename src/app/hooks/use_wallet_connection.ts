import { useEffect } from "react"
import { watchAccount } from "../blockchain/wallet"
import { selectAccount, selectDeployment, selectIsConnected } from "../redux/blockchain_selectors"
import { accountChanged } from "../redux/blockchain_slice"
import { loadAccount, openMarket, restoreConnection } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"

/** Finds the contracts and an earlier wallet connection side by side, follows the wallet to other accounts and loads what each account holds. */
export const useWalletConnection = (): void =>
{
	const dispatch = useAppDispatch()
	const account = useAppSelector(selectAccount)
	const deployment = useAppSelector(selectDeployment)
	const isConnected = useAppSelector(selectIsConnected)

	useEffect(() =>
	{
		dispatch(openMarket())
		dispatch(restoreConnection())
	}, [dispatch])

	useEffect(() =>
		isConnected ? watchAccount((nextAccount) => dispatch(accountChanged(nextAccount))) : () => null, [dispatch, isConnected])

	useEffect(() =>
	{
		if (isConnected && deployment !== null) dispatch(loadAccount())
	}, [account, deployment, dispatch, isConnected])
}
