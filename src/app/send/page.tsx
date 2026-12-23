import type { ReactNode } from "react"
import { SwapMain } from "../components/swap_main"

/** Renders the page for trading tokens with the form for sending them in front. */
const SendPage = (): ReactNode =>
	<SwapMain firstTab="Send" />

export default SendPage
