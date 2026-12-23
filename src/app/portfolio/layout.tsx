import type { ReactNode } from "react"
import { PortfolioFrame } from "../components/portfolio/portfolio_frame"

/** Renders the frame that all parts of the portfolio share. */
const PortfolioLayout = ({ children }: Readonly<{ children: ReactNode }>): ReactNode =>
	<PortfolioFrame>{children}</PortfolioFrame>

export default PortfolioLayout
