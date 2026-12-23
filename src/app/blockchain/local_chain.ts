import { hexlify, randomBytes, toQuantity } from "ethers"
import type { Eip1193Provider, JsonRpcProvider } from "ethers"
import { readMessages } from "./errors"
import { waitForReceipt } from "./rpc"

const LOCAL_CHAIN_IDS = [1337, 31337]
const START_OF_COUNTING = Date.UTC(2026, 0, 1)
const LOWEST_RAISED_COUNT = 1_000_000
const MAX_ADDED_BLOCKS = 100_000
const NO_BLOCK = 0
const NO_TRANSACTIONS = 0
const ADDRESS_LENGTH = 20

/** Tells whether a chain runs on the computer of a developer, where its history may be changed. */
export const isLocalChain = (chainId: number): boolean =>
	LOCAL_CHAIN_IDS.includes(chainId)

/** Returns the block that a wallet remembers from an earlier chain and asks for in vain, or zero when it is up to date. */
const loadLostBlock = async (wallet: Eip1193Provider): Promise<number> =>
{
	try {
		await wallet.request({ method: "eth_getBalance", params: [hexlify(randomBytes(ADDRESS_LENGTH)), "latest"] })

		return NO_BLOCK
	} catch (error) {
		const numbers = readMessages(error)
			.filter((message) => /block (tag|height|number)/i.test(message))
			.flatMap((message) => [...message.matchAll(/\d+/g)])
			.map(([digits]) => Number(digits))

		return Math.max(NO_BLOCK, ...numbers)
	}
}

/** Returns how many transactions a wallet believes that an account has sent, or none when the wallet cannot answer. */
const loadKnownCount = async (wallet: Eip1193Provider, account: string): Promise<number> =>
{
	try {
		return Number(await wallet.request({ method: "eth_getTransactionCount", params: [account, "latest"] }))
	} catch {
		return NO_TRANSACTIONS
	}
}

/** Sends an empty transaction from an account of the node and shows it to the wallet, which makes the wallet look for new blocks at once. */
const announceLatestBlock = async (wallet: Eip1193Provider, reader: JsonRpcProvider): Promise<void> =>
{
	const [helper] = (await reader.listAccounts()).slice(-1)
	const { hash } = await helper.sendTransaction({ to: helper.address })
	await waitForReceipt(hash, reader)
	await wallet.request({ method: "eth_getTransactionReceipt", params: [hash] })
}

/** Adds blocks to a local chain, raises the transaction count of an account and shows the wallet that something has changed. */
const liftChain = async (wallet: Eip1193Provider, account: string, count: number, missingBlocks: number, reader: JsonRpcProvider): Promise<void> =>
{
	if (count < LOWEST_RAISED_COUNT) await reader.send("hardhat_setNonce", [account, toQuantity(Date.now() - START_OF_COUNTING)])
	if (missingBlocks > 0) await reader.send("hardhat_mine", [toQuantity(missingBlocks), "0x0"])
	await announceLatestBlock(wallet, reader)
}

/** Lifts a restarted local chain above everything that a wallet remembers of the earlier one, as far as the node allows it. */
export const catchUpWithWallet = async (wallet: Eip1193Provider, account: string, reader: JsonRpcProvider): Promise<void> =>
{
	const [lostBlock, knownCount, latestBlock, count] = await Promise.all([
		loadLostBlock(wallet),
		loadKnownCount(wallet, account),
		reader.getBlockNumber(),
		reader.getTransactionCount(account),
	])
	const missingBlocks = Math.max(0, lostBlock - latestBlock)
	if (missingBlocks === 0 && count >= LOWEST_RAISED_COUNT && count === knownCount) return
	if (missingBlocks > MAX_ADDED_BLOCKS) throw new Error("Your wallet remembers another blockchain. Close its window for half a minute and try again.")

	await liftChain(wallet, account, count, missingBlocks, reader).catch(() => null)
}
