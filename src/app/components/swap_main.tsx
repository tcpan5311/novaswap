"use client"

import { Button } from "primereact/button"
import { Card } from "primereact/card"
import { useState } from "react"
import type { ReactNode } from "react"
import { SettingsMenu } from "./shared/settings_menu"
import { LimitPanel } from "./swap/limit_panel"
import { OrderList } from "./swap/order_list"
import { SendPanel } from "./swap/send_panel"
import { SwapPanel } from "./swap/swap_panel"

type SwapTab = "Swap" | "Limit" | "Send"

const TABS: SwapTab[] = ["Swap", "Limit", "Send"]
const PANELS = { Swap: SwapPanel, Limit: LimitPanel, Send: SendPanel }
const CARD_STYLE = { root: { className: "rounded bg-white p-4 shadow-xl sm:p-8" } }

/** Shows the page for trading tokens at once or at a limit price, and for sending them to others, which starts with one of the three. */
export const SwapMain = ({ firstTab }: { firstTab: SwapTab }): ReactNode =>
{
	const [selectedTab, setSelectedTab] = useState<SwapTab>(firstTab)
	const Panel = PANELS[selectedTab]

	return (
		<main className="mt-[5%] flex justify-center px-4">
			<div className="w-[561px]">
				<div className="flex items-center gap-4">
					{TABS.map((tab) => <Button key={tab} label={tab} outlined={tab !== selectedTab} onClick={() => setSelectedTab(tab)} />)}
					<SettingsMenu panelClassName="before:right-[15px] md:-right-[129px]! md:before:right-[144px]" />
				</div>
				<Card className="mt-[2%]" pt={CARD_STYLE}>
					<Panel />
				</Card>
				{selectedTab === "Limit" && <OrderList />}
			</div>
		</main>
	)
}
