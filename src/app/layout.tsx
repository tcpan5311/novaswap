import type { Metadata } from "next"
import type { ReactNode } from "react"
import { preload } from "react-dom"
import { Header } from "./components/header"
import { Providers } from "./components/providers"
import { API_ADDRESSES } from "./utils/api_addresses"
import "./globals.css"

export const metadata: Metadata = {
	title: "Novaswap",
	description: "Created using Next.js",
}

/** Renders the frame that all pages share and asks for the addresses of the contracts while the page is still loading. */
const RootLayout = ({ children }: Readonly<{ children: ReactNode }>): ReactNode =>
{
	preload(API_ADDRESSES.deployment, { as: "fetch", crossOrigin: "anonymous" })

	return (
		<html lang="en">
			<body className="bg-white font-sans text-base text-black antialiased">
				<Providers>
					<Header />
					{children}
				</Providers>
			</body>
		</html>
	)
}

export default RootLayout
