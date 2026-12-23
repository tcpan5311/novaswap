import Link from "next/link"
import type { ButtonProps } from "primereact/button"
import type { ReactNode } from "react"
import { getButtonClasses } from "../../theme/prime_theme"

interface LinkButtonProps {
	address: string
	label: string
	icon: ReactNode
	look: "filled" | "outlined" | "text"
}

/** Returns the properties that a button with the same look would have. */
const getButtonLook = (look: LinkButtonProps["look"], label: string, icon: ReactNode): ButtonProps =>
	({ icon, label, outlined: look === "outlined", text: look === "text" })

/** Shows a link to another page that looks like a button and is loaded in advance like every link. */
export const LinkButton = ({ address, label, icon, look }: LinkButtonProps): ReactNode =>
	<Link className={getButtonClasses(getButtonLook(look, label, icon))} href={address}>
		{icon}
		{label}
	</Link>
