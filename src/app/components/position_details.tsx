"use client"

import { IconArrowLeft } from "@tabler/icons-react"
import Link from "next/link"
import type { ReactNode } from "react"
import { useLinkedPosition } from "../hooks/use_linked_position"
import { selectIsConnected } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"
import { PositionHistory } from "./position_details/position_history"
import { PositionToolbar } from "./position_details/position_toolbar"
import { PositionValue } from "./position_details/position_value"
import { ConnectCard } from "./shared/connect_card"
import { LoadingTable } from "./shared/loading_table"

/** Shows the frame of the page with the way back to all positions. */
const DetailsFrame = ({ children }: { children: ReactNode }): ReactNode =>
	<main className="mx-auto w-full max-w-[1320px] px-4 pt-[15px] pb-10">
		<Link className="ml-4 flex w-fit items-center gap-1 text-lg font-heavy text-purple-800 hover:underline" href="/positions">
			<IconArrowLeft size={20} />
			Your positions
		</Link>
		{children}
	</main>

/** Shows the page as long as the position is on its way. */
export const PositionDetailsFallback = (): ReactNode =>
	<DetailsFrame>
		<div className="mt-6"><LoadingTable rowCount={5} /></div>
	</DetailsFrame>

/** Shows the page with everything about one position. */
export const PositionDetails = (): ReactNode =>
{
	const position = useLinkedPosition()
	const isConnected = useAppSelector(selectIsConnected)
	if (!isConnected) {
		return (
			<DetailsFrame>
				<div className="mt-6"><ConnectCard hint="Connect your wallet to view your current position" title="Welcome to your positions" /></div>
			</DetailsFrame>
		)
	}
	if (position === null) return <PositionDetailsFallback />

	return (
		<DetailsFrame>
			<PositionToolbar position={position} />
			<div className="mt-5 grid gap-5 px-2 pb-5 md:grid-cols-12 md:gap-x-16">
				<PositionHistory position={position} />
				<PositionValue position={position} />
			</div>
		</DetailsFrame>
	)
}
