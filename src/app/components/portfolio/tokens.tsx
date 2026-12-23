"use client"

import type { ReactNode } from "react"
import { useMarketPools } from "../../hooks/use_market_pools"
import { usePortfolio } from "../../hooks/use_portfolio"
import { formatDollars } from "../../utils/formatting"
import { LinkButton } from "../shared/link_button"
import { LoadingTable } from "../shared/loading_table"
import { TokenTable } from "./token_table"

/** Shows all tokens in the wallet with what they are worth together. */
export const Tokens = (): ReactNode =>
{
	const portfolio = usePortfolio(useMarketPools(null))
	if (portfolio === null) return <LoadingTable rowCount={3} />

	return (
		<>
			<div className="mb-5 flex flex-wrap items-end justify-between gap-4">
				<div>
					<p className="text-sm text-gray-700">In your wallet</p>
					<p className="mt-1 text-3xl leading-tight font-semibold">{formatDollars(portfolio.tokenValue)}</p>
				</div>
				<div className="flex gap-3">
					<LinkButton address="/" icon={null} label="Swap" look="filled" />
					<LinkButton address="/send" icon={null} label="Send" look="outlined" />
				</div>
			</div>
			<TokenTable hasShares portfolio={portfolio} />
		</>
	)
}
