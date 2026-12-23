import { IconCheck, IconCopy } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"

const ICON_SIZE = 16
const VISIBLE_TIME = 1500

interface CopyButtonProps {
	label: string
	text: string
}

/** Shows a button that copies a text and confirms it with a check mark for a moment. */
export const CopyButton = ({ label, text }: CopyButtonProps): ReactNode =>
{
	const [isCopied, setIsCopied] = useState(false)

	useEffect(() =>
	{
		if (!isCopied) return () => null
		const timer = setTimeout(() => setIsCopied(false), VISIBLE_TIME)

		return () => clearTimeout(timer)
	}, [isCopied])

	return (
		<Button
			text
			aria-label={isCopied ? "Copied" : label}
			icon={isCopied ? <IconCheck size={ICON_SIZE} /> : <IconCopy size={ICON_SIZE} />}
			size="small"
			onClick={() => window.navigator.clipboard.writeText(text).then(() => setIsCopied(true)).catch(() => null)}
		/>
	)
}
