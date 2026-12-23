import { useRouter } from "next/navigation"
import { Button } from "primereact/button"
import { Divider } from "primereact/divider"
import { useState } from "react"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { collectPositionFees } from "../../redux/blockchain_thunks"
import { useAppDispatch } from "../../redux/store"
import { FormDialog } from "../shared/form_dialog"
import { PairTitle } from "../shared/pair_title"
import { AddForm } from "./add_form"
import { RemoveForm } from "./remove_form"

type OpenDialog = "add" | "remove" | "none"

const FULL_PERCENT = 100

/** Shows the title of a position with the buttons that change it. */
export const PositionToolbar = ({ position }: { position: Position }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const router = useRouter()
	const [openDialog, setOpenDialog] = useState<OpenDialog>("none")
	const hasFees = position.fees.amount0 > 0n || position.fees.amount1 > 0n

	return (
		<div className="p-4">
			<div className="flex flex-wrap items-center justify-between pb-2.5">
				<PairTitle position={position} />
				<div className="mt-2.5 flex flex-wrap gap-2.5">
					<Button className="rounded-lg!" label="Add liquidity" onClick={() => setOpenDialog("add")} />
					<Button className="rounded-lg!" label="Remove liquidity" onClick={() => setOpenDialog("remove")} />
					<Button className="rounded-lg!" disabled={!hasFees} label="Collect Fee" onClick={() => dispatch(collectPositionFees(position))} />
				</div>
			</div>
			<Divider />

			<FormDialog isOpen={openDialog === "add"} title="Add liquidity" onClose={() => setOpenDialog("none")}>
				<AddForm position={position} onDone={() => setOpenDialog("none")} />
			</FormDialog>
			<FormDialog isOpen={openDialog === "remove"} title="Remove liquidity" onClose={() => setOpenDialog("none")}>
				<RemoveForm
					position={position}
					onDone={(percent) =>
					{
						setOpenDialog("none")
						if (percent === FULL_PERCENT) router.replace("/positions")
					}}
				/>
			</FormDialog>
		</div>
	)
}
