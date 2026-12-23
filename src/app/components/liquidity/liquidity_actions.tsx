import { IconPlus } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { LinkButton } from "../shared/link_button"

const ICON_SIZE = 18

/** Shows the links that lead to a new position in an existing pool and to a new pool. */
export const LiquidityActions = (): ReactNode =>
	<div className="flex flex-wrap gap-3">
		<LinkButton address="/positions/create" icon={<IconPlus size={ICON_SIZE} />} label="Create position" look="filled" />
		<LinkButton address="/pools/create" icon={<IconPlus size={ICON_SIZE} />} label="Create pool" look="outlined" />
	</div>
