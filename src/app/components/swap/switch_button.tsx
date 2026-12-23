import { IconTransfer } from "@tabler/icons-react"
import { Button } from "primereact/button"
import type { ReactNode } from "react"

/** Shows the button between two amounts that exchanges their tokens. */
export const SwitchButton = ({ onClick }: { onClick: () => void }): ReactNode =>
	<Button
		aria-label="Switch tokens"
		className="mx-auto mt-[5%] flex!"
		icon={<IconTransfer size={24} />}
		severity="secondary"
		onClick={onClick}
	/>
