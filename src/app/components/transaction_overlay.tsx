"use client"

import { BlockUI } from "primereact/blockui"
import { ProgressSpinner } from "primereact/progressspinner"
import type { ReactNode } from "react"
import { selectIsTransacting } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"

/** Covers the page while a transaction is on its way. */
export const TransactionOverlay = (): ReactNode =>
{
	const isTransacting = useAppSelector(selectIsTransacting)

	return <BlockUI fullScreen blocked={isTransacting} template={<ProgressSpinner aria-label="Waiting for the transaction" strokeWidth="6" />} />
}
