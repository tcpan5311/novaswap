import { Card } from "primereact/card"
import { useEffect, useMemo } from "react"
import type { ReactNode } from "react"
import { convertPairAmounts } from "../../blockchain/market_prices"
import type { Position, Token, TokenPair } from "../../blockchain/models"
import type { TokenAmounts } from "../../math/liquidity_math"
import { selectDollar, selectPools, selectTokens } from "../../redux/blockchain_selectors"
import { refreshPools } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { formatAmount, formatDollars } from "../../utils/formatting"
import { mergeTokens } from "../../utils/tokens"
import { TokenBadge } from "../shared/token_badge"

const CARD_STYLE = { root: { className: "w-full rounded-lg bg-white p-5 shadow-md md:w-9/10" } }

/** Shows how much of a token belongs to a position. */
const TokenRow = ({ token, amount }: { token: Token, amount: bigint }): ReactNode =>
	<div className="flex items-center justify-between gap-4 font-bold">
		<span className="flex items-center gap-2.5 text-gray-600">
			<TokenBadge symbol={token.symbol} />
			{token.symbol} position
		</span>
		<span className="min-w-0 break-words">{formatAmount(amount, token.decimals)}</span>
	</div>

/** Shows the amounts of both tokens of a pair. */
const TokenRows = ({ pair, amounts }: { pair: TokenPair, amounts: TokenAmounts }): ReactNode =>
	<div className="mt-5 flex flex-col gap-4">
		<TokenRow amount={amounts.amount0} token={pair.token0} />
		<TokenRow amount={amounts.amount1} token={pair.token1} />
	</div>

/** Shows what a position and its fees are worth. */
export const PositionValue = ({ position }: { position: Position }): ReactNode =>
{
	const { amounts, fees, pair } = position
	const dispatch = useAppDispatch()
	const dollar = useAppSelector(selectDollar)
	const pools = useAppSelector(selectPools)
	const knownTokens = useAppSelector(selectTokens)
	const tokens = useMemo(() => mergeTokens(knownTokens, [pair.token0, pair.token1]), [knownTokens, pair])

	useEffect(() =>
	{
		dispatch(refreshPools(tokens.map(({ address }) => address)))
	}, [dispatch, tokens])

	const [value, earnings] = useMemo(() =>
	{
		const loadedPools = Object.values(pools)

		return [amounts, fees].map((share) => dollar === null ? null : convertPairAmounts(share, pair, dollar, tokens, loadedPools))
	}, [amounts, dollar, fees, pair, pools, tokens])
	const hasFees = fees.amount0 > 0n || fees.amount1 > 0n

	return (
		<section className="flex min-w-0 flex-col items-center gap-5 md:col-span-5">
			<Card pt={CARD_STYLE}>
				<h2 className="text-xl font-bold">Position</h2>
				<p className="mt-2.5 text-[40px] leading-none font-medium">{formatDollars(value)}</p>
				<TokenRows amounts={amounts} pair={pair} />
			</Card>
			<Card pt={CARD_STYLE}>
				<h2 className="text-lg font-bold">Fees earned</h2>
				<p className="mt-0.5">{formatDollars(earnings)}</p>
				<p className="mt-px text-sm text-gray-600">{hasFees ? "Your earnings are ready to collect" : "You have no earnings yet"}</p>
				<TokenRows amounts={fees} pair={pair} />
			</Card>
		</section>
	)
}
