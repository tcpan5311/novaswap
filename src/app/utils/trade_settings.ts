const STORAGE_KEY = "novaswap.settings"
const BASIS_POINTS_PER_PERCENT = 100
const HIGHEST_SLIPPAGE_PERCENT = 50
const LOW_SLIPPAGE_PERCENT = 0.05
const HIGH_SLIPPAGE_PERCENT = 1
const LONGEST_DEADLINE_MINUTES = 4320

export const DEFAULT_DEADLINE_MINUTES = 30
export const AUTOMATIC_LIQUIDITY_SLIPPAGE = 50

export interface TradeSettings {
	slippagePercent: number | null
	deadlineMinutes: number
}

export interface SettingHint {
	severity: "error" | "warning"
	text: string
}

/** Creates the settings for all transactions, where no slippage stands for the automatic one. */
export const createTradeSettings = (slippagePercent: number | null, deadlineMinutes: number): TradeSettings =>
	({ slippagePercent, deadlineMinutes })

export const DEFAULT_SETTINGS = createTradeSettings(null, DEFAULT_DEADLINE_MINUTES)

/** Creates a hint about a typed setting, which is an error when the setting cannot be used. */
const createSettingHint = (severity: SettingHint["severity"], text: string): SettingHint =>
	({ severity, text })

/** Reads a typed slippage in percent, or returns null for the automatic one when the text is empty or not allowed. */
export const readSlippage = (text: string): number | null =>
	/\d/.test(text) && Number(text) >= 0 && Number(text) <= HIGHEST_SLIPPAGE_PERCENT ? Number(text) : null

/** Reads a typed number of minutes, or returns the default when the text is empty or not allowed. */
export const readDeadline = (text: string): number =>
{
	const minutes = Number(text)

	return Number.isInteger(minutes) && minutes >= 1 && minutes <= LONGEST_DEADLINE_MINUTES ? minutes : DEFAULT_DEADLINE_MINUTES
}

/** Returns what the user should know about a typed slippage, or null when there is nothing to say. */
export const getSlippageHint = (text: string): SettingHint | null =>
{
	if (!/\d/.test(text)) return null

	const percent = Number(text)
	if (percent > HIGHEST_SLIPPAGE_PERCENT) return createSettingHint("error", `Enter no more than ${HIGHEST_SLIPPAGE_PERCENT}%. Until then the automatic slippage applies.`)
	if (percent < LOW_SLIPPAGE_PERCENT) return createSettingHint("warning", `Slippage below ${LOW_SLIPPAGE_PERCENT}% may result in a failed transaction.`)
	if (percent > HIGH_SLIPPAGE_PERCENT) return createSettingHint("warning", "Your transaction may be frontrun and result in an unfavorable trade.")

	return null
}

/** Returns what the user should know about a typed deadline, or null when there is nothing to say. */
export const getDeadlineHint = (text: string): SettingHint | null =>
	text === "" || Number(text) === readDeadline(text)
		? null
		: createSettingHint("error", `Enter 1 to ${LONGEST_DEADLINE_MINUTES} minutes. Until then ${DEFAULT_DEADLINE_MINUTES} minutes apply.`)

/** Returns the slippage that applies in hundredths of a percent, which is the automatic one unless the user has chosen another. */
export const getAppliedSlippage = ({ slippagePercent }: TradeSettings, automaticSlippage: number): number =>
	slippagePercent === null ? automaticSlippage : Math.round(slippagePercent * BASIS_POINTS_PER_PERCENT)

/** Loads the settings of an earlier visit, where everything that is missing or not allowed is replaced by its default. */
export const loadTradeSettings = (): TradeSettings =>
{
	try {
		const stored: unknown = JSON.parse(String(window.localStorage.getItem(STORAGE_KEY)))
		const fields = new Map(typeof stored === "object" && stored !== null ? Object.entries(stored) : [])

		return createTradeSettings(readSlippage(String(fields.get("slippagePercent"))), readDeadline(String(fields.get("deadlineMinutes"))))
	} catch {
		return DEFAULT_SETTINGS
	}
}

/** Stores the settings for later visits, unless the browser does not allow it. */
export const saveTradeSettings = (settings: TradeSettings): void =>
{
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
	} catch {
		return
	}
}
