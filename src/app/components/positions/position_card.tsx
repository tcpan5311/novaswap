import type { ReactNode } from "react"
import type { PositionWorth } from "../../utils/portfolio"
import { formatDollars } from "../../utils/formatting"
import { formatPairAmounts, getPriceTexts } from "../../utils/positions"
import { PoolName } from "../shared/pool_name"
import { RangeBar } from "../shared/range_bar"
import { RangeTag } from "../shared/range_tag"

/** Shows one fact about a position with its name above it. */
const Fact = ({ name, children }: { name: string, children: ReactNode }): ReactNode =>
	<div className="min-w-0">
		<dt className="text-gray-600">{name}</dt>
		<dd className="break-words">{children}</dd>
	</div>

/** Shows the key facts of a position. */
export const PositionCard = ({ worth: { earnings, position, value } }: { worth: PositionWorth }): ReactNode =>
{
	const { amounts, fees, liquidity, pair, pool, range } = position
	const prices = getPriceTexts(position)

	return (
		<article className="px-5 py-5 text-sm sm:px-6">
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<div className="flex flex-wrap items-center gap-3 text-base">
					<PoolName fee={pool.id.fee} pair={pair} />
					<RangeTag position={position} />
				</div>
				<div className="text-right">
					<p className="text-lg leading-tight font-semibold">{formatDollars(value)}</p>
					<p className="text-gray-700">{formatDollars(earnings)} in fees</p>
				</div>
			</div>
			<div className="mt-4 flex items-center gap-4">
				<span className="shrink-0"><span className="text-gray-600">Min </span>{prices.min}</span>
				<RangeBar position={position} />
				<span className="shrink-0"><span className="text-gray-600">Max </span>{prices.max}</span>
			</div>
			<dl className="mt-4 grid gap-x-6 gap-y-3 min-[480px]:grid-cols-2 md:grid-cols-3">
				<Fact name="Current price">{prices.current} {pair.token1.symbol} per {pair.token0.symbol}</Fact>
				<Fact name="Tokens added">{formatPairAmounts(amounts, pair)}</Fact>
				<Fact name="Fees earned">{formatPairAmounts(fees, pair)}</Fact>
				<Fact name="Ticks">{range.lowerTick} to {range.upperTick}</Fact>
				<Fact name="Liquidity">{String(liquidity)}</Fact>
			</dl>
		</article>
	)
}
