import { toQuantity } from "ethers"
import type { Eip1193Provider } from "ethers"
import { readErrorCodes } from "./errors"
import type { Call } from "./session"

const FORMAT_VERSION = "2.0.0"
const POLLING_INTERVAL = 500
const CONFIRMED_STATUS = 200
const FAILED_STATUS = 400
const ATOMIC_STATES = ["supported", "ready"]
const REFUSAL_CODES = [-32601, 4200, 5700, 5710, 5740, 5750, 5760]
const NO_VALUE = "0x0"

/** Returns a property of an unknown value, or null when the value has no properties. */
const readField = (value: unknown, name: string): unknown =>
	typeof value === "object" && value !== null ? Reflect.get(value, name) : null

/** Tells whether a wallet can confirm several calls on a chain at once, so that either all of them take effect or none. */
const supportsBatches = async (wallet: Eip1193Provider, account: string, chainId: string): Promise<boolean> =>
{
	try {
		const capabilities: unknown = await wallet.request({ method: "wallet_getCapabilities", params: [account, [chainId]] })
		const atomic = readField(readField(capabilities, chainId), "atomic")

		return ATOMIC_STATES.includes(String(readField(atomic, "status")))
	} catch {
		return false
	}
}

/** Waits until a wallet has completed a batch and returns the hash of its transaction. */
const waitForBatch = async (wallet: Eip1193Provider, id: string): Promise<string> =>
{
	const report: unknown = await wallet.request({ method: "wallet_getCallsStatus", params: [id] })
	const status = Number(readField(report, "status"))
	const receipts = readField(report, "receipts")
	if (status >= FAILED_STATUS) throw new Error("The wallet could not complete the transaction")
	if (status >= CONFIRMED_STATUS && Array.isArray(receipts) && receipts.length > 0) return String(readField(receipts[receipts.length - 1], "transactionHash"))

	await new Promise((resolve) => setTimeout(resolve, POLLING_INTERVAL))

	return waitForBatch(wallet, id)
}

/** Hands several calls to a wallet for a single confirmation and returns the number of the batch, or null when the wallet refuses to send them together. */
const submitBatch = async (wallet: Eip1193Provider, account: string, chainId: string, calls: Call[]): Promise<string | null> =>
{
	const request = {
		version: FORMAT_VERSION,
		from: account,
		chainId,
		atomicRequired: true,
		calls: calls.map(({ data, to }) => ({ to, data, value: NO_VALUE })),
	}
	try {
		const answer: unknown = await wallet.request({ method: "wallet_sendCalls", params: [request] })

		return String(typeof answer === "string" ? answer : readField(answer, "id"))
	} catch (error) {
		if (readErrorCodes(error).some((code) => REFUSAL_CODES.includes(code))) return null
		throw error
	}
}

/** Has several calls confirmed at once and returns the hash of their transaction, or null when nothing was sent because the wallet cannot do that. */
export const sendBatch = async (wallet: Eip1193Provider, account: string, chainId: number, calls: Call[]): Promise<string | null> =>
{
	const chain = toQuantity(chainId)
	if (!await supportsBatches(wallet, account, chain)) return null
	const id = await submitBatch(wallet, account, chain, calls)

	return id === null ? null : waitForBatch(wallet, id)
}
