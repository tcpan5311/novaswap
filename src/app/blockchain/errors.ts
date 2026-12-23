import { isCallException, isError, isHexString } from "ethers"
import type { ErrorDescription } from "ethers"
import { errorInterface } from "./contracts"
import { RPC_URL } from "./rpc"

interface KnownCause {
	pattern: RegExp
	text: string
}

const REJECTION_CODE = 4001
const SELECTOR_LENGTH = 10
const NO_DATA = "0x"
const INNER_ERRORS = ["error", "info", "data", "cause"]
const FEE_TEXT = "Your account does not hold enough of the native currency to pay the network fee."
const SLIPPAGE_TEXT = "The price moved beyond the allowed slippage. Try again or raise the limit."
const STEP_TEXT = "Your wallet is out of step with the blockchain. Close its window for half a minute and try again."

export const MISSING_CONTRACTS_TEXT = "The current contracts are not on this blockchain. Deploy them with npm run deploy."

const CONTRACT_TEXTS = new Map([
	["ERC20InsufficientAllowance", "The contract may not spend enough of your tokens. Try again."],
	["ERC20InsufficientBalance", "Your account does not hold enough tokens."],
	["DeadlinePassed", "The transaction was confirmed after its deadline. Try again or allow more minutes in the settings."],
	["NotEnoughLiquidity", "The pool does not hold enough liquidity."],
	["OrderExpired", "The order has expired."],
	["InvalidSignature", "The token did not accept your signature. Try again."],
	["OrderNotOpen", "The order has been closed already."],
	["SafeERC20FailedOperation", "A token transfer failed."],
	["SignatureExpired", "The transaction was confirmed after its deadline. Try again or allow more minutes in the settings."],
	["SlippageCheckFailed", SLIPPAGE_TEXT],
	["TooLittleReceived", SLIPPAGE_TEXT],
	["TooMuchLiquidity", "The deposit is too large for this price range."],
	["TooMuchRequested", SLIPPAGE_TEXT],
	["ZeroLiquidity", "The deposit is too small for this price range."],
])

/** Creates the explanation of a cause that is recognised by its message. */
const createKnownCause = (pattern: RegExp, text: string): KnownCause =>
	({ pattern, text })

const KNOWN_CAUSES = [
	createKnownCause(/insufficient funds|enough funds/i, FEE_TEXT),
	createKnownCause(/nonce|block (tag|height|number)/i, STEP_TEXT),
	createKnownCause(/fetch|ECONNREFUSED|endpoint/i, `The blockchain cannot be reached at ${RPC_URL}.`),
]

/** Returns an error together with all errors inside of it, from the outermost to the innermost. */
const collectErrors = (error: unknown): object[] =>
	typeof error === "object" && error !== null ? [error, ...INNER_ERRORS.flatMap((name) => collectErrors(Reflect.get(error, name)))] : []

/** Returns the codes of an error and of the errors inside of it, from the outermost to the innermost. */
export const readErrorCodes = (error: unknown): number[] =>
	collectErrors(error)
		.map((part): unknown => Reflect.get(part, "code"))
		.filter((code) => typeof code === "number")

/** Returns the messages of an error and of the errors inside of it, from the outermost to the innermost. */
export const readMessages = (error: unknown): string[] =>
	collectErrors(error)
		.map((part): unknown => Reflect.get(part, "shortMessage" in part ? "shortMessage" : "message"))
		.filter((message) => typeof message === "string")

/** Returns the error of a contract that is hidden somewhere in an error, or null when no contract was involved. */
const findContractError = (error: unknown): ErrorDescription | null =>
	collectErrors(error)
		.map((part): unknown => Reflect.get(part, "data"))
		.filter((data) => typeof data === "string" && isHexString(data) && data.length >= SELECTOR_LENGTH)
		.reduce<ErrorDescription | null>((found, data) => found === null ? errorInterface.parseError(String(data)) : found, null)

/** Explains the error that a contract returned. */
const describeContractError = ({ name }: ErrorDescription): string =>
{
	const text = CONTRACT_TEXTS.get(name)

	return text ? text : `The contract refused the transaction: ${name}.`
}

/** Tells whether the user turned down a request in the wallet. */
const isRejection = (error: unknown): boolean =>
	isError(error, "ACTION_REJECTED") || (typeof error === "object" && error !== null && "code" in error && error.code === REJECTION_CODE)

/** Returns a sentence that explains to the user what went wrong. */
export const describeError = (error: unknown): string =>
{
	if (isRejection(error)) return "You rejected the request in your wallet."
	const contractError = findContractError(error)
	if (contractError !== null) return describeContractError(contractError)
	if (isCallException(error)) return error.data && error.data !== NO_DATA ? "The contract refused the transaction." : "The contract refused the transaction without a reason."
	if (isError(error, "BAD_DATA")) return MISSING_CONTRACTS_TEXT

	const messages = readMessages(error)
	const cause = KNOWN_CAUSES.find(({ pattern }) => messages.some((message) => pattern.test(message)))
	if (cause) return cause.text
	if (messages.length === 0) return String(error)

	return isError(error, "UNKNOWN_ERROR") ? `The wallet reported: ${messages[messages.length - 1]}` : messages[0]
}
