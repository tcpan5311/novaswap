import { Button } from "primereact/button"
import type { ReactNode } from "react"
import { selectConnection } from "../../redux/blockchain_selectors"
import { connectWallet } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"

interface ActionButtonProps {
	label: string
	isEnabled: boolean
	className: string
	onClick: () => void
}

/** Shows the main button of a form, which offers to connect the wallet as long as there is none. */
export const ActionButton = ({ label, isEnabled, className, onClick }: ActionButtonProps): ReactNode =>
{
	const dispatch = useAppDispatch()
	const connection = useAppSelector(selectConnection)
	const classes = `w-full rounded-lg! ${className}`

	return connection === "connected"
		? <Button className={classes} disabled={!isEnabled} label={label} onClick={onClick} />
		: <Button className={classes} disabled={connection === "connecting"} label="Connect Wallet" onClick={() => dispatch(connectWallet())} />
}
