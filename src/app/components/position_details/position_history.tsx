import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { selectHistory } from "../../redux/blockchain_selectors"
import { refreshPriceHistory } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { getPriceTexts } from "../../utils/positions"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { PositionPicture } from "./position_picture"

type Period = "1d" | "1w" | "1m" | "1y" | "all"
type View = "Chart" | "Nft"

const DAY = 86_400
const MARGIN = { top: 10, right: 30, bottom: 0, left: 0 }
const PERIOD_LENGTHS: Record<Period, number> = { "1d": DAY, "1w": 7 * DAY, "1m": 30 * DAY, "1y": 365 * DAY, "all": Number.MAX_SAFE_INTEGER }
const PERIODS: PillOption<Period>[] = [
	{ label: "1D", value: "1d" },
	{ label: "1W", value: "1w" },
	{ label: "1M", value: "1m" },
	{ label: "1Y", value: "1y" },
	{ label: "All Time", value: "all" },
]
const VIEWS: PillOption<View>[] = [
	{ label: "Chart", value: "Chart" },
	{ label: "NFT", value: "Nft" },
]

/** Loads the chart separately, so that the rest of the page does not wait for it. */
const PriceChart = dynamic(async () => (await import("../shared/price_chart")).PriceChart, { ssr: false })

/** Shows a price with its name. */
const NamedPrice = ({ name, price }: { name: string, price: string }): ReactNode =>
	<div className="font-bold">
		<p className="text-gray-600">{name}</p>
		<p className="break-words">{price}</p>
	</div>

/** Shows the price history or the picture of a position, followed by the prices of its range. */
export const PositionHistory = ({ position }: { position: Position }): ReactNode =>
{
	const { pair, pool: { id } } = position
	const dispatch = useAppDispatch()
	const [period, setPeriod] = useState<Period>("1d")
	const [view, setView] = useState<View>("Chart")
	const points = useAppSelector((state) => selectHistory(state, id, PERIOD_LENGTHS[period]))
	const prices = getPriceTexts(position)

	useEffect(() =>
	{
		dispatch(refreshPriceHistory({ id, pair, period: PERIOD_LENGTHS[period] }))
	}, [dispatch, id, pair, period])

	return (
		<section className="min-w-0 md:col-span-7">
			<div className="h-[400px] p-4">
				{view === "Chart"
					? <PriceChart hasDots={false} margin={MARGIN} points={points}>{null}</PriceChart>
					: <PositionPicture position={position} />}
			</div>
			<div className="mt-2.5 grid grid-cols-12 gap-4 sm:ml-[50px]">
				<PillTabs className="col-span-12 lg:col-span-6" label="Period" options={PERIODS} value={period} onChoose={setPeriod} />
				<PillTabs className="col-span-12 lg:col-span-4 lg:col-start-9" label="View" options={VIEWS} value={view} onChoose={setView} />
			</div>
			<div className="mt-7 grid grid-cols-3 gap-4 sm:ml-[55px]">
				<h2 className="col-span-3 text-xl font-bold">Price Range</h2>
				<NamedPrice name="Min price" price={prices.min} />
				<NamedPrice name="Max price" price={prices.max} />
				<NamedPrice name="Market price" price={prices.current} />
			</div>
		</section>
	)
}
