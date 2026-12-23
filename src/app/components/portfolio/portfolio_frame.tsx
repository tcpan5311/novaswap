"use client"

import type { ReactNode } from "react"
import { selectAccount, selectIsConnected } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { shortenAddress } from "../../utils/formatting"
import { ConnectCard } from "../shared/connect_card"
import { CopyButton } from "../shared/copy_button"
import { LinkTabs } from "../shared/link_tabs"
import type { LinkTab } from "../shared/link_tabs"
import { PageFrame } from "../shared/page_frame"

const TABS: LinkTab[] = [
	{ address: "/portfolio", label: "Overview" },
	{ address: "/portfolio/tokens", label: "Tokens" },
	{ address: "/portfolio/pools", label: "Pools" },
	{ address: "/portfolio/nfts", label: "NFTs" },
	{ address: "/portfolio/activity", label: "Activity" },
]

/** Shows the account to which a portfolio belongs. */
const AccountLabel = ({ account }: { account: string }): ReactNode =>
	<div className="flex h-9 items-center gap-1 rounded-full bg-purple-50 pr-1 pl-4 text-sm font-semibold text-purple-800">
		{shortenAddress(account)}
		<CopyButton label="Copy address" text={account} />
	</div>

/** Shows the frame that all parts of the portfolio share, and asks for a wallet as long as there is none. */
export const PortfolioFrame = ({ children }: { children: ReactNode }): ReactNode =>
{
	const account = useAppSelector(selectAccount)
	const isConnected = useAppSelector(selectIsConnected)

	return (
		<PageFrame actions={isConnected ? <AccountLabel account={account} /> : null} hint="Everything that your wallet holds on this network." title="Portfolio">
			<LinkTabs label="Portfolio" tabs={TABS} />
			<div className="mt-6">
				{isConnected
					? children
					: <ConnectCard hint="Connect your wallet to see your tokens, your positions and what you have done." title="Your portfolio appears here" />}
			</div>
		</PageFrame>
	)
}
