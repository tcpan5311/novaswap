import { formatUnits, parseUnits } from "ethers"
import type { Token } from "../blockchain/models"
import { PRICE_DECIMALS } from "../math/price_math"

const MAX_WHOLE_DIGITS = 30
const VISIBLE_DECIMALS = 6
const DIGITS_OF_SMALL_AMOUNTS = 4
const DIGITS_ON_AXIS = 4
const DIGITS_OF_PRICES = 6
const DIGITS_OF_INVERTED_PRICES = 12
const THOUSAND = 1_000
const MILLION = 1_000_000
const SMALLEST_PERCENT = 0.01
const BASIS_POINTS_PER_PERCENT = 100
const DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const MILLIONS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 })
const PERCENTS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
const LARGE_AMOUNTS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, roundingMode: "trunc" })
const MEDIUM_AMOUNTS = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4, roundingMode: "trunc" })
const SMALL_AMOUNTS = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4, roundingMode: "trunc" })

/** Removes the zeros at the end of a decimal number. */
const removeTrailingZeros = (text: string): string =>
	text.includes(".") ? text.replace(/\.?0+$/, "") : text

/** Writes a positive number with a limited number of digits after its leading zeros and without an exponent. */
const writeDigits = (value: number, digits: number): string =>
{
	const decimals = digits - 1 - Math.floor(Math.log10(value))

	return removeTrailingZeros(value.toFixed(Math.min(Math.max(decimals, 0), PRICE_DECIMALS)))
}

/** Tells whether a text is a number, or the beginning of one, with a limited number of digits. */
export const isDecimalText = (text: string, maxDecimals: number): boolean =>
	new RegExp(`^\\d{0,${MAX_WHOLE_DIGITS}}${maxDecimals === 0 ? "" : `\\.?\\d{0,${maxDecimals}}`}$`).test(text)

/** Reads a typed amount in the smallest unit of its token, where an unfinished number counts as zero. */
export const parseAmount = (text: string, decimals: number): bigint =>
{
	const supportedText = text.includes(".") ? text.slice(0, text.indexOf(".") + 1 + decimals) : text

	return /\d/.test(supportedText) ? parseUnits(supportedText, decimals) : 0n
}

/** Writes an amount with all of its decimals, like a user would type it. */
export const writeAmount = (amount: bigint, decimals: number): string =>
	removeTrailingZeros(formatUnits(amount, decimals))

/** Writes an amount with six decimals, or with more when it is very small, and never rounds it up. */
export const formatAmount = (amount: bigint, decimals: number): string =>
{
	const text = formatUnits(amount, decimals)
	const point = text.indexOf(".")
	if (point === -1) return text

	const leadingZeros = text.startsWith("0.") ? text.slice(point + 1).search(/[1-9]/) : 0
	const visibleDecimals = Math.max(VISIBLE_DECIMALS, leadingZeros + DIGITS_OF_SMALL_AMOUNTS)

	return removeTrailingZeros(text.slice(0, point + 1 + visibleDecimals))
}

/** Writes an amount of a token with its symbol. */
export const formatTokenAmount = (amount: bigint, { decimals, symbol }: Token): string =>
	`${formatAmount(amount, decimals)} ${symbol}`

/** Returns the number format that shows an amount of a certain size with about as many digits as somebody can take in at a glance. */
const getShortFormat = (value: number): Intl.NumberFormat =>
{
	if (value >= THOUSAND) return LARGE_AMOUNTS

	return value >= 1 ? MEDIUM_AMOUNTS : SMALL_AMOUNTS
}

/** Writes an amount of a token for a table, with a few digits that are never rounded up. */
export const formatShortAmount = (amount: bigint, { decimals, symbol }: Token): string =>
{
	const value = Number(formatUnits(amount, decimals))

	return `${getShortFormat(value).format(value)} ${symbol}`
}

/** Writes a price with six decimals, or with six digits after the leading zeros when it is below one. */
export const formatPrice = (price: number): string =>
	price === 0 || price >= 1 ? removeTrailingZeros(price.toFixed(VISIBLE_DECIMALS)) : writeDigits(price, DIGITS_OF_PRICES)

/** Turns the price of one token in another one into the price of the other one, written with twelve digits. */
export const invertPrice = (price: string): string =>
	writeDigits(1 / Number(price), DIGITS_OF_INVERTED_PRICES)

/** Writes a price for the axis of a chart, where little space is available. */
export const formatAxisPrice = (price: number): string =>
	String(Number(price.toPrecision(DIGITS_ON_AXIS)))

/** Writes an amount of dollars, or a neutral text when it is unknown. */
export const formatDollars = (value: number | null): string =>
{
	if (value === null) return "N/A"

	return value === 0 ? "$0" : DOLLARS.format(value)
}

/** Writes an amount of dollars for a table, where millions are shortened. */
export const formatShortDollars = (value: number): string =>
	value < MILLION ? formatDollars(value) : MILLIONS.format(value)

/** Writes a percentage with no more than two decimals. */
export const formatPercent = (percent: number): string =>
	percent > 0 && percent < SMALLEST_PERCENT ? `<${SMALLEST_PERCENT}%` : `${PERCENTS.format(percent)}%`

/** Writes a number of hundredths of a percent as a percentage. */
export const formatBasisPoints = (basisPoints: number): string =>
	formatPercent(basisPoints / BASIS_POINTS_PER_PERCENT)

/** Writes the first and the last characters of an account, which are enough to recognise it. */
export const shortenAddress = (address: string): string =>
	`${address.slice(0, 6)}...${address.slice(-4)}`.toLowerCase()
