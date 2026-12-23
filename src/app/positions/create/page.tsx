import { Suspense } from "react"
import type { ReactNode } from "react"
import { PositionCreate, PositionCreateFallback } from "../../components/position_create"

/** Renders the page for opening a new position. */
const PositionCreatePage = (): ReactNode =>
	<Suspense fallback={<PositionCreateFallback />}>
		<PositionCreate />
	</Suspense>

export default PositionCreatePage
