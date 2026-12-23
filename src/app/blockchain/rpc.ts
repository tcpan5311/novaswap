import { JsonRpcProvider, Network } from "ethers"
import type { Provider, TransactionReceipt } from "ethers"

const DEFAULT_RPC_URL = "http://127.0.0.1:8545"
const MAX_REQUESTS_PER_BATCH = 50
const NO_DELAY = 0
const POLLING_INTERVAL = 1000
const SHORTEST_PAUSE = 50
const LONGEST_PAUSE = 1000
const MAX_FAILURES = 8

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || DEFAULT_RPC_URL

const readers = new Map<number, JsonRpcProvider>()

/** Creates a connection to the chain that bundles requests which are made at the same time. */
export const createReader = (url: string, chainId: number): JsonRpcProvider =>
	new JsonRpcProvider(url, chainId, {
		batchMaxCount: MAX_REQUESTS_PER_BATCH,
		batchStallTime: NO_DELAY,
		cacheTimeout: -1,
		pollingInterval: POLLING_INTERVAL,
		staticNetwork: Network.from(chainId),
	})

/** Returns the shared connection through which the application reads a chain. */
export const getReader = (chainId: number): JsonRpcProvider =>
{
	const existing = readers.get(chainId)
	if (existing) return existing

	const reader = createReader(RPC_URL, chainId)
	readers.set(chainId, reader)

	return reader
}

/** Waits until a transaction is part of a block and returns its receipt, also when the node does not answer for a moment. */
export const waitForReceipt = async (hash: string, reader: Provider): Promise<TransactionReceipt> =>
{
	let pause = SHORTEST_PAUSE
	let failures = 0
	while (failures < MAX_FAILURES) {
		try {
			const receipt = await reader.getTransactionReceipt(hash)
			if (receipt !== null) return receipt
			failures = 0
		} catch {
			failures += 1
		}
		await new Promise((resolve) => setTimeout(resolve, pause))
		pause = Math.min(pause * 2, LONGEST_PAUSE)
	}
	throw new Error("The blockchain stopped answering, so it is not certain whether the transaction has gone through.")
}

/** Asks a node for the id of its chain and fails at once when the node cannot be reached. */
export const requestChainId = async (url: string): Promise<number> =>
{
	const response = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
	})
	const { result }: { result: unknown } = await response.json()

	return Number(result)
}
