import { IconWallet } from "@tabler/icons-react"
import { Button } from "primereact/button"
import type { ReactNode } from "react"
import { selectConnection } from "../../redux/blockchain_selectors"
import { connectWallet } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"

const ICON_SIZE = 24

/** Shows the button that connects a wallet. */
export const ConnectButton = (): ReactNode =>
{
	const dispatch = useAppDispatch()
	const isConnecting = useAppSelector(selectConnection) === "connecting"

	return (
		<Button
			disabled={isConnecting}
			icon={<IconWallet size={ICON_SIZE} />}
			iconPos="right"
			label="Connect Wallet"
			onClick={() => dispatch(connectWallet())}
		/>
	)
}
