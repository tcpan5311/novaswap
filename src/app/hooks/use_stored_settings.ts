import { useEffect } from "react"
import { settingsChanged } from "../redux/blockchain_slice"
import { useAppDispatch } from "../redux/store"
import { loadTradeSettings } from "../utils/trade_settings"

/** Applies the settings of an earlier visit as soon as the page runs in the browser. */
export const useStoredSettings = (): void =>
{
	const dispatch = useAppDispatch()

	useEffect(() =>
	{
		dispatch(settingsChanged(loadTradeSettings()))
	}, [dispatch])
}
