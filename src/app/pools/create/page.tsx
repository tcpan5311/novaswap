import { Suspense } from "react"
import type { ReactNode } from "react"
import { PoolCreate, PoolCreateFallback } from "../../components/pool_create"

/** Renders the page for creating a pool. */
const PoolCreatePage = (): ReactNode =>
	<Suspense fallback={<PoolCreateFallback />}>
		<PoolCreate />
	</Suspense>

export default PoolCreatePage
