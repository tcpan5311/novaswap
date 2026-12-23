"use client"

import { IconBrandSupernova, IconMenu2, IconPlugConnectedX, IconSettingsCheck } from "@tabler/icons-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "primereact/button"
import { OverlayPanel } from "primereact/overlaypanel"
import { useEffect, useRef } from "react"
import type { ReactNode } from "react"
import { useOrderChecks } from "../hooks/use_order_checks"
import { useStoredSettings } from "../hooks/use_stored_settings"
import { useWalletConnection } from "../hooks/use_wallet_connection"
import { selectAccount, selectConnection } from "../redux/blockchain_selectors"
import { disconnectWallet } from "../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../redux/store"
import { joinClasses } from "../utils/class_names"
import { shortenAddress } from "../utils/formatting"
import { ConnectButton } from "./shared/connect_button"

const TRADE_PAGES = ["/", "/limit", "/send"]
const LINKS = [
	{ address: "/", label: "Trade" },
	{ address: "/pools", label: "Pools" },
	{ address: "/positions", label: "Positions" },
	{ address: "/portfolio", label: "Portfolio" },
]

/** Tells whether the current page is the one behind a link of the header or belongs to it. */
const isCurrent = (address: string, currentAddress: string): boolean =>
	address === "/" ? TRADE_PAGES.includes(currentAddress) : currentAddress === address || currentAddress.startsWith(`${address}/`)

/** Shows the links to the main pages, where the current one is underlined. */
const PageLinks = (): ReactNode =>
{
	const currentAddress = usePathname()

	return LINKS.map(({ address, label }) => (
		<Link
			key={address}
			aria-current={isCurrent(address, currentAddress) ? "page" : false}
			className={joinClasses(
				"text-sm underline-offset-8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current",
				isCurrent(address, currentAddress) ? "font-semibold underline decoration-2" : "hover:underline",
			)}
			href={address}
		>
			{label}
		</Link>
	))
}

/** Shows the connected account with a panel from which it can be disconnected. */
const AccountMenu = ({ account }: { account: string }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const panel = useRef<OverlayPanel>(null)

	return (
		<div className="relative flex">
			<Button
				icon={<IconSettingsCheck size={24} />}
				label={shortenAddress(account)}
				onClick={(event) => panel.current && panel.current.toggle(event)}
			/>
			<OverlayPanel
				ref={panel}
				appendTo="self"
				className="top-[calc(100%+11.5px)]! right-[5px]! left-auto! z-1 w-[300px] before:absolute before:right-[69px] before:-top-[5px] before:size-2.5 before:rotate-45 before:border-t before:border-l before:border-gray-200 before:bg-white"
			>
				<Button
					icon={<IconPlugConnectedX size={24} />}
					iconPos="right"
					label="Disconnect"
					onClick={() => dispatch(disconnectWallet())}
				/>
			</OverlayPanel>
		</div>
	)
}

/** Shows the connected account, or the button that connects one. */
const WalletArea = (): ReactNode =>
{
	const account = useAppSelector(selectAccount)

	return useAppSelector(selectConnection) === "connected" ? <AccountMenu account={account} /> : <ConnectButton />
}

/** Shows a button for narrow screens that opens the links to the main pages, and closes them when the user has chosen one. */
const SmallMenu = (): ReactNode =>
{
	const currentAddress = usePathname()
	const panel = useRef<OverlayPanel>(null)

	useEffect(() =>
	{
		if (panel.current) panel.current.hide()
	}, [currentAddress])

	return (
		<div className="relative flex sm:hidden">
			<Button aria-label="Menu" icon={<IconMenu2 size={24} />} onClick={(event) => panel.current && panel.current.toggle(event)} />
			<OverlayPanel ref={panel} appendTo="self" className="top-[calc(100%+8px)]! right-0! left-auto! z-1 w-[200px] text-purple-800">
				<nav aria-label="Pages" className="flex flex-col gap-4 py-1">
					<PageLinks />
				</nav>
			</OverlayPanel>
		</div>
	)
}

/** Shows the name of the application, the links to its pages and the state of the wallet. */
export const Header = (): ReactNode =>
{
	useStoredSettings()
	useWalletConnection()
	useOrderChecks()

	return (
		<header className="flex h-[60px] items-center justify-between border-b border-black bg-purple-900 pt-px pr-4 text-white sm:pr-0">
			<div className="flex items-center gap-4">
				<IconBrandSupernova size={45} stroke={1.5} />
				<span className="hidden text-lg font-extrabold min-[420px]:inline">NOVASWAP</span>
			</div>
			<div className="flex items-center gap-3 sm:gap-5">
				<nav aria-label="Pages" className="hidden items-center gap-5 sm:flex">
					<PageLinks />
				</nav>
				<WalletArea />
				<SmallMenu />
			</div>
		</header>
	)
}
