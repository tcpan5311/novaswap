import type { Activity, ActivityKind, TokenSum } from "../blockchain/activities"
import { formatShortAmount, shortenAddress } from "./formatting"

export type ActivityGroup = "all" | "swaps" | "liquidity" | "transfers" | "orders"

const SECONDS_PER_MINUTE = 60
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86_400], ["hour", 3_600], ["minute", SECONDS_PER_MINUTE]]
const AGES = new Intl.RelativeTimeFormat("en-US", { numeric: "always" })
const EXPLORERS = new Map([[1, "https://etherscan.io/tx/"], [11_155_111, "https://sepolia.etherscan.io/tx/"]])

const KIND_LABELS: Record<ActivityKind, string> = {
	swap: "Swap",
	send: "Sent",
	receive: "Received",
	create: "Pool created",
	add: "Liquidity added",
	remove: "Liquidity removed",
	collect: "Fees collected",
	place: "Limit order placed",
	fill: "Limit order filled",
	cancel: "Limit order closed",
}

const GROUPS: Record<ActivityKind, ActivityGroup> = {
	swap: "swaps",
	send: "transfers",
	receive: "transfers",
	create: "liquidity",
	add: "liquidity",
	remove: "liquidity",
	collect: "liquidity",
	place: "orders",
	fill: "orders",
	cancel: "orders",
}

/** Returns the words for the kind of an activity. */
export const getActivityLabel = ({ kind }: Activity): string =>
	KIND_LABELS[kind]

/** Tells whether an activity belongs to a group and contains a search text in its words, its tokens, its account or its transaction. */
export const matchesActivity = (activity: Activity, group: ActivityGroup, query: string): boolean =>
{
	const { counterparty, hash, kind } = activity
	const text = [getActivityLabel(activity), formatActivityAmounts(activity), counterparty, hash].join(" ").toLowerCase()

	return (group === "all" || GROUPS[kind] === group) && text.includes(query.trim().toLowerCase())
}

/** Writes several amounts next to each other. */
const writeSums = (sums: TokenSum[]): string =>
	sums.map(({ amount, token }) => formatShortAmount(amount, token)).join(" + ")

/** Writes what the user has paid and received, or the number of the position when no tokens were involved. */
export const formatActivityAmounts = ({ paid, received, tokenId }: Activity): string =>
{
	if (paid.length === 0 && received.length === 0) return tokenId === "" ? "" : `Position #${tokenId}`

	return [paid, received].filter((sums) => sums.length > 0).map(writeSums).join(" → ")
}

/** Writes the account at the other end of a transfer, or nothing when no other account was involved. */
export const formatCounterparty = ({ counterparty, kind }: Activity): string =>
	counterparty === "" ? "" : `${kind === "send" ? "to" : "from"} ${shortenAddress(counterparty)}`

/** Returns the current time, or the time of the latest activity when the clock of the chain is ahead. */
export const getReferenceTime = (activities: Activity[], currentTime: number): number =>
	activities.reduce((latest, { time }) => Math.max(latest, time), currentTime)

/** Writes how long ago something has happened. */
export const formatAge = (time: number, currentTime: number): string =>
{
	const age = currentTime - time
	const unit = UNITS.find(([, seconds]) => age >= seconds)

	return unit ? AGES.format(-Math.floor(age / unit[1]), unit[0]) : "Just now"
}

/** Returns the address at which a block explorer shows a transaction, or an empty text when no explorer knows the chain. */
export const getExplorerPage = (hash: string, chainId: number): string =>
{
	const explorer = EXPLORERS.get(chainId)

	return explorer ? `${explorer}${hash}` : ""
}
