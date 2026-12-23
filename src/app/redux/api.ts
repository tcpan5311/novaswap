import { parseDeployment } from "../blockchain/models"
import type { Deployment } from "../blockchain/models"
import { API_ADDRESSES } from "../utils/api_addresses"

const JSON_HEADERS = { "Content-Type": "application/json" }

export interface OrderCheck {
	isFillerReady: boolean
	filledCount: number
}

/** Sends a request to the server of the application and returns the fields of its answer. */
const requestJson = async (url: string, options: RequestInit): Promise<Record<string, unknown>> =>
{
	const response = await fetch(url, options)
	const answer: unknown = await response.json().catch(() => null)
	const fields = typeof answer === "object" && answer !== null ? Object.fromEntries(Object.entries(answer)) : {}
	if (!response.ok) throw new Error(typeof fields.error === "string" ? fields.error : `The server answered with status ${response.status}`)

	return fields
}

/** Loads the addresses of the deployed contracts. */
export const requestDeployment = async (): Promise<Deployment> =>
{
	const { data } = await requestJson(API_ADDRESSES.deployment, { method: "GET" })
	const deployment = parseDeployment(data)
	if (deployment === null) throw new Error("The deployment file is incomplete. Deploy the contracts again.")

	return deployment
}

/** Asks the server to deploy all contracts to the local chain. */
export const requestContractDeployment = async (): Promise<void> =>
{
	await requestJson(API_ADDRESSES.contractDeployment, { method: "POST" })
}

/** Asks the server to fill the limit orders whose price has been reached. */
export const requestOrderCheck = async (): Promise<OrderCheck> =>
{
	const { filledCount, isReady } = await requestJson(API_ADDRESSES.orderCheck, { method: "POST" })

	return { isFillerReady: isReady === true, filledCount: Number(filledCount) }
}

/** Signs the link to a position, so that its address does not reveal the position. */
export const requestPositionToken = async (tokenId: string, amount0: string, amount1: string): Promise<string> =>
{
	const { token } = await requestJson(API_ADDRESSES.positionLink, {
		method: "POST",
		headers: JSON_HEADERS,
		body: JSON.stringify({ action: "sign", tokenId, token0Amount0: amount0, token1Amount1: amount1 }),
	})

	return String(token)
}

/** Reads the position behind a signed link, or returns an empty text when the link leads nowhere. */
export const requestPositionId = async (token: string): Promise<string> =>
{
	const { tokenId } = await requestJson(API_ADDRESSES.positionLink, {
		method: "POST",
		headers: JSON_HEADERS,
		body: JSON.stringify({ action: "verify", token }),
	})

	return typeof tokenId === "string" ? tokenId : ""
}
