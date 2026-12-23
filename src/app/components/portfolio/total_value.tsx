import { Card } from "primereact/card"
import { MeterGroup } from "primereact/metergroup"
import type { ReactNode } from "react"
import { useKnownPools } from "../../hooks/use_known_pools"
import { selectDollar } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { formatDollars, formatPercent } from "../../utils/formatting"
import { getExposures, getTotalValue } from "../../utils/portfolio"
import type { Exposure, Portfolio } from "../../utils/portfolio"
import { getTokenColor } from "../../utils/tokens"

const CARD_STYLE = { root: { className: "rounded-xl border border-gray-300 bg-white p-6 shadow-sm" } }
const METER_STYLE = {
	metercontainer: { className: "flex h-2 gap-0.5" },
	meter: { className: "rounded-full" },
}

/** Shows a part of the total value with its name. */
const Part = ({ name, value }: { name: string, value: number }): ReactNode =>
	<div>
		<dt className="text-sm text-gray-700">{name}</dt>
		<dd className="mt-0.5 font-semibold">{formatDollars(value)}</dd>
	</div>

/** Shows how the portfolio is spread over the tokens as a bar with the name and the share of every token below it. */
const ExposureBar = ({ exposures }: { exposures: Exposure[] }): ReactNode =>
	<MeterGroup
		aria-label="Shares of the tokens"
		className="mt-6"
		labelList={() => (
			<ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
				{exposures.map(({ percent, token }) => (
					<li key={token.address} className="flex items-center gap-2">
						<span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: getTokenColor(token.symbol) }} />
						<span className="font-semibold">{token.symbol}</span>
						<span className="text-gray-700">{formatPercent(percent)}</span>
					</li>
				))}
			</ul>
		)}
		pt={METER_STYLE}
		values={exposures.map(({ percent, token }) => ({ label: token.symbol, value: percent, color: getTokenColor(token.symbol) }))}
	/>

/** Shows what everything together is worth, where it is and which tokens it consists of. */
export const TotalValue = ({ portfolio }: { portfolio: Portfolio }): ReactNode =>
{
	const dollar = useAppSelector(selectDollar)
	const pools = useKnownPools()
	const exposures = dollar === null || pools === null ? [] : getExposures(portfolio, dollar, pools)
	const hasUnknownPrice = portfolio.holdings.some(({ balance, price }) => balance > 0n && price === null)

	return (
		<Card pt={CARD_STYLE}>
			<h2 className="text-sm text-gray-700">Total value</h2>
			<p className="mt-1 text-[32px] leading-none font-semibold break-words sm:text-[48px]">{formatDollars(getTotalValue(portfolio))}</p>
			<dl className="mt-6 grid gap-4 sm:grid-cols-3">
				<Part name="In your wallet" value={portfolio.tokenValue} />
				<Part name="In pools" value={portfolio.liquidityValue} />
				<Part name="Fees to collect" value={portfolio.earnings} />
			</dl>
			{exposures.length > 0 && <ExposureBar exposures={exposures} />}
			{hasUnknownPrice && <p className="mt-4 text-sm text-gray-700">Tokens that no pool trades yet have no price and are not included.</p>}
		</Card>
	)
}
