import type { ReactNode } from "react"
import { LinkTabs } from "../shared/link_tabs"
import type { LinkTab } from "../shared/link_tabs"
import { PageFrame } from "../shared/page_frame"
import { LiquidityActions } from "./liquidity_actions"

const TABS: LinkTab[] = [
	{ address: "/positions", label: "Your positions" },
	{ address: "/pools", label: "Pools" },
]

interface LiquidityFrameProps {
	title: string
	hint: string
	children: ReactNode
}

/** Shows the frame that the pages for positions and pools share, with the actions that both of them offer. */
export const LiquidityFrame = ({ title, hint, children }: LiquidityFrameProps): ReactNode =>
	<PageFrame actions={<LiquidityActions />} hint={hint} title={title}>
		<LinkTabs label="Liquidity" tabs={TABS} />
		{children}
	</PageFrame>
