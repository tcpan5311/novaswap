import { IconX } from "@tabler/icons-react"
import { Dialog } from "primereact/dialog"
import type { ReactNode } from "react"

interface FormDialogProps {
	title: string
	isOpen: boolean
	children: ReactNode
	onClose: () => void
}

/** Shows a dialog that closes through its close button only, so that a stray click does not discard an entry. */
export const FormDialog = ({ title, isOpen, children, onClose }: FormDialogProps): ReactNode =>
	<Dialog
		blockScroll
		closeIcon={<IconX size={20} stroke={1.5} />}
		closeOnEscape={false}
		draggable={false}
		header={title}
		resizable={false}
		visible={isOpen}
		onHide={onClose}
	>
		{children}
	</Dialog>
