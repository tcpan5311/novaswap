import { DataView } from "primereact/dataview"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { useOpenPosition } from "../../hooks/use_open_position"
import { joinClasses } from "../../utils/class_names"
import type { PositionWorth } from "../../utils/portfolio"
import { matchesFilter, matchesPair } from "../../utils/positions"
import type { RangeFilter } from "../../utils/positions"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { SearchField } from "../shared/search_field"
import { PositionCard } from "./position_card"

const CARDS_PER_PAGE = 5
const NO_HIGHLIGHT = -1
const STEPS = new Map([["ArrowDown", 1], ["ArrowUp", -1]])
const FILTERS: PillOption<RangeFilter>[] = [
	{ label: "All", value: "all" },
	{ label: "In range", value: "inside" },
	{ label: "Out of range", value: "outside" },
]

interface ListPlace {
	highlight: number
	first: number
}

/** Returns the entry that an arrow key leads to, within the bounds of the list. */
const moveHighlight = (highlight: number, step: number, length: number): number =>
	Math.min(Math.max(highlight + step, 0), length - 1)

/** Creates the place in the list to which the user has moved, which is an entry and the page on which it stands. */
const createListPlace = (highlight: number): ListPlace =>
	({ highlight, first: Math.floor(Math.max(highlight, 0) / CARDS_PER_PAGE) * CARDS_PER_PAGE })

/** Shows the positions of the user with a search field that also selects them with the arrow keys. */
export const PositionList = ({ worths }: { worths: PositionWorth[] }): ReactNode =>
{
	const openPosition = useOpenPosition()
	const [query, setQuery] = useState("")
	const [filter, setFilter] = useState<RangeFilter>("all")
	const [{ first, highlight }, setPlace] = useState(() => createListPlace(NO_HIGHLIGHT))
	const matches = useMemo(() =>
		worths.filter(({ position }) => matchesPair(position.pair, query) && matchesFilter(position, filter)), [filter, query, worths])

	return (
		<section className="mt-6">
			<div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
				<SearchField
					placeholder="Search token pair (e.g., ETH, LINK)"
					value={query}
					onKeyDown={(event) =>
					{
						const step = STEPS.get(event.key)
						if (step && matches.length > 0) {
							event.preventDefault()
							setPlace(createListPlace(moveHighlight(highlight, step, matches.length)))
						}
						if (event.key === "Enter" && highlight in matches) openPosition(matches[highlight].position)
					}}
					onType={(text) =>
					{
						setQuery(text)
						setPlace(createListPlace(NO_HIGHLIGHT))
					}}
				/>
				<PillTabs
					className=""
					label="Range"
					options={FILTERS}
					value={filter}
					onChoose={(nextFilter) =>
					{
						setFilter(nextFilter)
						setPlace(createListPlace(NO_HIGHLIGHT))
					}}
				/>
			</div>
			<DataView
				currentPageReportTemplate="{first} to {last} of {totalRecords} positions"
				emptyMessage="No position matches your search."
				first={first}
				listTemplate={(items: PositionWorth[]) => items.map((worth) => (
					<button
						key={worth.position.tokenId}
						className={joinClasses(
							"block w-full cursor-pointer rounded-xl border bg-white text-left shadow-sm hover:border-purple-600 focus-visible:outline-2 focus-visible:outline-purple-600",
							worth === matches[highlight] ? "border-purple-600 bg-purple-50" : "border-gray-300",
						)}
						type="button"
						onClick={() => openPosition(worth.position)}
					>
						<PositionCard worth={worth} />
					</button>
				))}
				paginator={matches.length > CARDS_PER_PAGE}
				paginatorTemplate="CurrentPageReport PrevPageLink PageLinks NextPageLink"
				rows={CARDS_PER_PAGE}
				value={matches}
				onPage={(event) => setPlace({ highlight: NO_HIGHLIGHT, first: event.first })}
			/>
		</section>
	)
}
