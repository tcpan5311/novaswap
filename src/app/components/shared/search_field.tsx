import { IconSearch } from "@tabler/icons-react"
import { IconField } from "primereact/iconfield"
import { InputIcon } from "primereact/inputicon"
import { InputText } from "primereact/inputtext"
import type { KeyboardEvent, ReactNode } from "react"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"

const FIELD_STYLE = { root: { className: joinClasses(FIELD_FRAME, "h-10 pr-3 pl-10 text-sm") } }

interface SearchFieldProps {
	placeholder: string
	value: string
	onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
	onType: (text: string) => void
}

/** Shows a field for a search text. */
export const SearchField = ({ placeholder, value, onKeyDown, onType }: SearchFieldProps): ReactNode =>
	<IconField className="relative min-w-[240px] grow" iconPosition="left">
		<InputIcon className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-600">
			<IconSearch size={18} />
		</InputIcon>
		<InputText
			aria-label={placeholder}
			autoComplete="off"
			placeholder={placeholder}
			pt={FIELD_STYLE}
			value={value}
			onChange={(event) => onType(event.target.value)}
			onKeyDown={onKeyDown}
		/>
	</IconField>
