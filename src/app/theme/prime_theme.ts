import type { PrimeReactPTOptions } from "primereact/api"
import type { ButtonPassThroughMethodOptions, ButtonProps } from "primereact/button"
import type { ColumnPassThroughMethodOptions } from "primereact/column"
import type { ListBoxPassThroughMethodOptions } from "primereact/listbox"
import type { PaginatorPassThroughMethodOptions } from "primereact/paginator"
import type { SelectButtonPassThroughMethodOptions } from "primereact/selectbutton"
import type { TagPassThroughMethodOptions } from "primereact/tag"
import { joinClasses } from "../utils/class_names"

interface StyledElement {
	className: string
}

export const FIELD_FRAME = "w-full rounded border border-gray-400 bg-white placeholder:text-gray-500 focus:border-purple-600 focus:outline-none"

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600"
const PAGE_BUTTON = `flex size-8 cursor-pointer items-center justify-center rounded text-sm disabled:cursor-not-allowed disabled:text-gray-500 ${FOCUS_RING}`
const PAGE_ARROW = { className: `${PAGE_BUTTON} text-purple-800 enabled:hover:bg-purple-600/10` }
const CLOSE_BUTTON = `flex size-7 shrink-0 cursor-pointer items-center justify-center rounded text-gray-700 hover:bg-gray-50 ${FOCUS_RING}`

const FADE = {
	timeout: 150,
	classNames: {
		enter: "opacity-0",
		enterActive: "opacity-100 transition-opacity duration-150",
		exit: "opacity-100",
		exitActive: "opacity-0 transition-opacity duration-150",
	},
}

/** Returns the classes for the colours of a button. */
const getButtonColors = ({ outlined, severity, text }: ButtonProps): string =>
{
	if (outlined) return "border-purple-600 bg-transparent text-purple-600 enabled:hover:bg-purple-600/5"
	if (text) return "border-transparent bg-transparent text-purple-600 enabled:hover:bg-purple-600/12"
	if (severity === "secondary") return "border-gray-400 bg-white text-gray-900 enabled:hover:bg-gray-50"

	return "border-transparent bg-purple-600 text-white enabled:hover:bg-purple-700"
}

/** Returns the classes for the size of a button, which has less space on the side of its icon. */
const getButtonSize = ({ icon, iconPos, label, size }: ButtonProps): string =>
{
	if (icon && !label) return size === "small" ? "size-7" : "size-[42px]"
	if (size === "large") return icon ? "h-[42px] flex-row-reverse pr-[15px] pl-[22px] text-base" : "h-[42px] px-[22px] text-base"
	if (!icon) return "h-9 px-[18px] text-sm"

	return iconPos === "right" ? "h-9 flex-row-reverse pr-3 pl-[18px] text-sm" : "h-9 pr-[18px] pl-3 text-sm"
}

/** Returns the classes of a button according to its colours, its size and its shape. */
export const getButtonClasses = (props: ButtonProps): string =>
	joinClasses(
		"inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 border leading-none font-semibold whitespace-nowrap select-none",
		"enabled:active:translate-y-px disabled:cursor-not-allowed disabled:border-transparent disabled:bg-gray-100 disabled:text-gray-500",
		FOCUS_RING,
		getButtonColors(props),
		getButtonSize(props),
		props.rounded ? "rounded-full" : "rounded",
	)

/** Styles a button. */
const styleButton = ({ props }: ButtonPassThroughMethodOptions): StyledElement =>
	({ className: getButtonClasses(props) })

/** Hides the empty label of a button that shows only an icon. */
const styleButtonLabel = ({ props }: ButtonPassThroughMethodOptions): StyledElement =>
	({ className: props.label ? "" : "hidden" })

/** Styles the head of a table column, which reacts to the pointer when the table can be sorted by it and stands out when it is. */
const styleHeaderCell = ({ context, props }: ColumnPassThroughMethodOptions): StyledElement =>
	({
		className: joinClasses(
			"px-3 py-3 text-left text-sm font-semibold first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6",
			context.sorted ? "text-purple-600" : "text-purple-800",
			props.sortable ? "cursor-pointer select-none hover:text-purple-600 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600" : "",
			props.className ? props.className : "",
		),
	})

/** Places the title of a table column above its values, which are on the right side when they are numbers. */
const styleHeaderContent = ({ props }: ColumnPassThroughMethodOptions): StyledElement =>
	({ className: joinClasses("flex items-center gap-1 whitespace-nowrap", props.align === "right" ? "justify-end" : "") })

/** Styles a value in a table, where the digits of numbers stand below each other, or the message of an empty table, which belongs to no column. */
const styleBodyCell = ({ props }: ColumnPassThroughMethodOptions): StyledElement =>
	({
		className: joinClasses(
			"px-3 py-3.5 text-sm first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6 sm:text-base",
			props && props.align === "right" ? "text-right tabular-nums" : "",
		),
	})

/** Styles an option of a list, with a highlight for the one that the keyboard has reached. */
const styleListOption = ({ context }: ListBoxPassThroughMethodOptions): StyledElement =>
	({ className: joinClasses("cursor-pointer outline-none", context.focused ? "underline decoration-purple-600" : "") })

/** Styles an option of a pill shaped choice, with a highlight for the selected one. */
const stylePill = ({ context }: SelectButtonPassThroughMethodOptions): StyledElement =>
	({
		className: joinClasses(
			"flex h-[34px] grow cursor-pointer items-center justify-center rounded-full px-4 text-sm leading-none whitespace-nowrap select-none",
			FOCUS_RING,
			context.selected ? "bg-purple-600 text-white" : "text-purple-800 hover:bg-purple-600/10",
		),
	})

/** Styles the number of a table page, with a highlight for the current one. */
const stylePageButton = ({ context }: PaginatorPassThroughMethodOptions): StyledElement =>
	({ className: joinClasses(PAGE_BUTTON, context.active ? "bg-purple-600 font-semibold text-white" : "text-purple-800 hover:bg-purple-600/10") })

/** Styles a tag in green for good news, in red for bad news, in grey for old news and in purple for neutral facts. */
const styleTag = ({ props }: TagPassThroughMethodOptions): StyledElement =>
	({
		className: joinClasses(
			"inline-flex h-5 items-center rounded-full border border-transparent px-2.5 tracking-[0.25px] whitespace-nowrap text-white",
			props.severity ? "text-2xs font-bold uppercase" : "bg-purple-600 text-base",
			props.severity === "success" ? "bg-positive" : "",
			props.severity === "danger" ? "bg-negative" : "",
			props.severity === "info" ? "bg-purple-600" : "",
			props.severity === "secondary" ? "bg-gray-600" : "",
		),
	})

export const PRIME_THEME: PrimeReactPTOptions = {
	avatar: {
		root: { className: "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white" },
		label: { className: "text-xs font-bold" },
	},
	avatargroup: {
		root: { className: "inline-flex shrink-0 -space-x-2" },
	},
	blockui: {
		mask: { className: "flex items-center justify-center bg-white/75 backdrop-blur-[2px]" },
	},
	breadcrumb: {
		menu: { className: "flex items-center leading-none font-heavy text-purple-800" },
		separator: { className: "mx-3 font-normal text-gray-700" },
	},
	button: {
		root: styleButton,
		label: styleButtonLabel,
	},
	card: {
		root: { className: "rounded-lg border border-gray-300 bg-white p-5 shadow-sm" },
	},
	datatable: {
		root: { className: "overflow-hidden rounded-xl border border-gray-300 bg-white shadow-sm" },
		wrapper: { className: "overflow-x-auto" },
		table: { className: "w-full" },
		headerRow: { className: "border-b border-gray-300 bg-purple-50" },
		bodyRow: { className: "border-b border-gray-200 last:border-b-0 hover:bg-purple-50" },
		emptyMessage: { className: "h-32 text-center text-gray-700" },
		column: {
			headerCell: styleHeaderCell,
			headerContent: styleHeaderContent,
			bodyCell: styleBodyCell,
		},
	},
	dataview: {
		content: { className: "flex flex-col gap-4 pb-4" },
	},
	dialog: {
		mask: { className: "bg-black/60 p-4" },
		root: { className: "flex max-h-full w-[440px] max-w-full flex-col overflow-y-auto rounded bg-white shadow-xl" },
		header: { className: "flex h-[60px] shrink-0 items-center justify-between pr-[11px] pl-4" },
		headerTitle: { className: "text-base font-heavy text-purple-800" },
		closeButton: { className: CLOSE_BUTTON },
		content: { className: "px-4 pb-4" },
		transition: FADE,
	},
	divider: {
		root: { className: "border-t-4 border-purple-600" },
	},
	inputnumber: {
		root: { className: "flex" },
	},
	inputswitch: {
		root: { className: "relative inline-flex h-6 w-11 shrink-0" },
		input: { className: "peer absolute inset-0 z-1 size-full cursor-pointer appearance-none opacity-0" },
		slider: {
			className: "absolute inset-0 rounded-full bg-gray-500 before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-white before:shadow-xs before:transition-transform peer-checked:bg-purple-600 peer-checked:before:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-purple-600",
		},
	},
	inputtext: {
		root: { className: `h-9 px-3 text-sm ${FIELD_FRAME}` },
	},
	listbox: {
		filterContainer: { className: "relative" },
		filterIcon: { className: "absolute inset-y-0 left-2.5 my-auto size-4 text-gray-600" },
		filterInput: { root: { className: `h-9 pr-3 pl-[34px] text-sm ${FIELD_FRAME}` } },
		wrapper: { className: "mt-4 overflow-y-auto" },
		item: styleListOption,
	},
	overlaypanel: {
		root: { className: "absolute rounded border border-gray-200 bg-white shadow-md" },
		content: { className: "px-4 py-3" },
		transition: FADE,
	},
	paginator: {
		root: { className: "flex items-center gap-1 border-t border-gray-300 px-4 py-2.5 sm:px-6" },
		current: { className: "mr-auto text-sm text-gray-700" },
		prevPageButton: PAGE_ARROW,
		pages: { className: "flex gap-1" },
		pageButton: stylePageButton,
		nextPageButton: PAGE_ARROW,
	},
	progressspinner: {
		root: { className: "size-9" },
		spinner: { className: "animate-spin" },
		circle: { className: "stroke-purple-600 [stroke-dasharray:90_40] [stroke-linecap:round]" },
	},
	scrollpanel: {
		wrapper: { className: "relative float-left size-full overflow-hidden" },
		content: { className: "relative size-full overflow-auto scrollbar-none" },
		barX: { className: "hidden" },
		barY: { className: "relative top-0 z-1 w-[7px] cursor-pointer rounded-full bg-black/40 hover:bg-black/50 [&.p-scrollpanel-hidden]:invisible" },
	},
	selectbutton: {
		root: { className: "flex justify-center" },
		button: stylePill,
	},
	skeleton: {
		root: { className: "animate-pulse rounded bg-gray-200" },
	},
	steps: {
		menuitem: {
			className: "relative pb-[42px] not-last:before:absolute not-last:before:top-[47px] not-last:before:bottom-[5px] not-last:before:left-[21px] not-last:before:w-0.5 not-last:before:bg-purple-600 last:pb-0",
		},
	},
	tag: {
		root: styleTag,
	},
	toast: {
		root: { className: "w-96 max-w-[calc(100vw-40px)]" },
		message: { className: "mb-4 rounded border border-l-4 border-gray-300 bg-white shadow-md" },
		content: { className: "flex items-start gap-3 p-4 text-sm" },
		icon: { className: "hidden" },
		text: { className: "grow break-words" },
		closeButton: { className: CLOSE_BUTTON },
		transition: FADE,
	},
}
