"use client"

import { Button } from "primereact/button"
import type { ReactNode } from "react"
import { deployContracts } from "../redux/blockchain_thunks"
import { useAppDispatch } from "../redux/store"

/** Shows the button that deploys all contracts to the local blockchain. */
export const DeployContract = (): ReactNode =>
{
	const dispatch = useAppDispatch()

	return (
		<div className="flex h-screen items-center justify-center">
			<Button label="Deploy Contract" size="large" onClick={() => dispatch(deployContracts())} />
		</div>
	)
}
