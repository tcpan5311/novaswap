import { Tag } from "primereact/tag"
import type { ReactNode } from "react"
import { formatFee } from "../../utils/routes"

const TAG_STYLE = {
	root: { className: "inline-flex h-5 items-center rounded-full bg-purple-600/10 px-2 text-2xs font-semibold whitespace-nowrap text-purple-600" },
}

/** Shows the fee of a pool as a small label. */
export const FeeTag = ({ fee }: { fee: number }): ReactNode =>
	<Tag pt={TAG_STYLE} value={formatFee(fee)} />
