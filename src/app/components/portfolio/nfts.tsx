"use client"

import { IconPhotoOff } from "@tabler/icons-react"
import { DataView } from "primereact/dataview"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { useOpenPosition } from "../../hooks/use_open_position"
import { usePositions } from "../../hooks/use_positions"
import { LiquidityActions } from "../liquidity/liquidity_actions"
import { PositionPicture } from "../position_details/position_picture"
import { EmptyState } from "../shared/empty_state"
import { FeeTag } from "../shared/fee_tag"
import { LoadingTable } from "../shared/loading_table"
import { RangeTag } from "../shared/range_tag"
import { getPairLabel } from "../../utils/tokens"

const CARDS_PER_PAGE = 8
const VIEW_STYLE = { content: { className: "" } }

/** Shows one token with the picture that the position manager draws for it. */
const TokenCard = ({ position, onOpen }: { position: Position, onOpen: () => void }): ReactNode =>
	<button
		className="flex cursor-pointer flex-col overflow-hidden rounded-xl border border-gray-300 bg-white text-left shadow-sm hover:border-purple-600 focus-visible:outline-2 focus-visible:outline-purple-600"
		type="button"
		onClick={onOpen}
	>
		<span className="block h-[300px] w-full bg-purple-50 p-4"><PositionPicture position={position} /></span>
		<span className="flex flex-col gap-2 p-4">
			<span className="font-semibold">Position #{position.tokenId}</span>
			<span className="flex flex-wrap items-center gap-2 text-sm">
				{getPairLabel(position.pair)}
				<FeeTag fee={position.pool.id.fee} />
			</span>
			<span><RangeTag position={position} /></span>
		</span>
	</button>

/** Shows the positions of the user as the tokens that stand for them. */
export const Nfts = (): ReactNode =>
{
	const positions = usePositions()
	const openPosition = useOpenPosition()
	if (positions === null) return <LoadingTable rowCount={4} />
	if (positions.length === 0) {
		return (
			<EmptyState hint="Every liquidity position is a token of its own. Open one and it appears here." icon={<IconPhotoOff size={26} />} title="Your wallet holds no NFTs yet">
				<LiquidityActions />
			</EmptyState>
		)
	}

	return (
		<DataView
			currentPageReportTemplate="{first} to {last} of {totalRecords} NFTs"
			listTemplate={(items: Position[]) => (
				<div className="grid gap-5 min-[480px]:grid-cols-2 lg:grid-cols-4">
					{items.map((position) => <TokenCard key={position.tokenId} position={position} onOpen={() => openPosition(position)} />)}
				</div>
			)}
			paginator={positions.length > CARDS_PER_PAGE}
			paginatorTemplate="CurrentPageReport PrevPageLink PageLinks NextPageLink"
			pt={VIEW_STYLE}
			rows={CARDS_PER_PAGE}
			value={positions}
		/>
	)
}
