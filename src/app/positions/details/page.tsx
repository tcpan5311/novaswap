import { Suspense } from "react"
import type { ReactNode } from "react"
import { PositionDetails, PositionDetailsFallback } from "../../components/position_details"

/** Renders the page with the details of one position. */
const PositionDetailsPage = (): ReactNode =>
	<Suspense fallback={<PositionDetailsFallback />}>
		<PositionDetails />
	</Suspense>

export default PositionDetailsPage
