import { ZeroAddress, isCallException, isError } from "ethers"
import type { JsonRpcSigner, Provider } from "ethers"
import { getNftManagerContract } from "./contracts"
import { MISSING_CONTRACTS_TEXT } from "./errors"
import type { Deployment } from "./models"

export interface Call {
	to: string
	data: string
}

export type BatchSender = (calls: Call[]) => Promise<string | null>

export interface Session {
	account: string
	deployment: Deployment
	reader: Provider
	signer: JsonRpcSigner
	sendBatch: BatchSender
	deadlineMinutes: number
}

/** Creates a call to a contract. */
export const createCall = (to: string, data: string): Call =>
	({ to, data })

/** Creates everything that is needed to send transactions, where the batch sender answers with null when the wallet cannot confirm several calls at once. */
export const createSession = (
	account: string,
	deployment: Deployment,
	reader: Provider,
	signer: JsonRpcSigner,
	sendBatch: BatchSender,
	deadlineMinutes: number,
): Session =>
	({ account, deployment, reader, signer, sendBatch, deadlineMinutes })

/** Makes sure that a chain holds the current contracts by asking for something that older ones cannot answer. */
export const requireContracts = async ({ UniswapV3NFTManagerAddress }: Deployment, reader: Provider): Promise<void> =>
{
	try {
		await getNftManagerContract(UniswapV3NFTManagerAddress, reader).getPositionsOf(ZeroAddress, 0, 0)
	} catch (error) {
		throw isCallException(error) || isError(error, "BAD_DATA") ? new Error(MISSING_CONTRACTS_TEXT) : error
	}
}

/** Returns the current time in seconds, or the time of the latest block when the clock of the chain is ahead. */
export const loadCurrentTime = async (reader: Provider): Promise<number> =>
{
	const block = await reader.getBlock("latest")
	const time = Math.floor(Date.now() / 1000)

	return block === null ? time : Math.max(time, block.timestamp)
}
