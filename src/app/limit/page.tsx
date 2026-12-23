import type { ReactNode } from "react"
import { SwapMain } from "../components/swap_main"

/** Renders the page for trading tokens with the form for limit orders in front. */
const LimitPage = (): ReactNode =>
	<SwapMain firstTab="Limit" />

export default LimitPage
