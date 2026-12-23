import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ZeroAddress, makeError } from "ethers"
import type { Eip1193Provider } from "ethers"
import { describeError } from "../../src/app/blockchain/errors"
import { catchUpWithWallet, isLocalChain } from "../../src/app/blockchain/local_chain"
import { requireContracts } from "../../src/app/blockchain/session"
import { loadTokens } from "../../src/app/blockchain/tokens"
import { withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const OUT_OF_STEP = "Your wallet is out of step with the blockchain. Close its window for half a minute and try again."

interface WalletMemory {
	block: number
	count: number
	requests: string[]
}

/** Creates the memory of a wallet that has seen a block and a number of transactions. */
const createWalletMemory = (block: number, count: number): WalletMemory =>
	({ block, count, requests: [] })

/** Creates the error in which MetaMask wraps an answer of the blockchain. */
const createWalletError = (message: string): Error =>
	Object.assign(new Error("Internal JSON-RPC error."), { code: -32603, data: { code: -32000, message, data: { message } } })

/** Creates the error that the library reports when it does not know the answer of a wallet. */
const createUnknownError = (message: string): Error =>
	makeError("could not coalesce error", "UNKNOWN_ERROR", { error: createWalletError(message) })

/** Creates a wallet that relies on what it remembers until somebody shows it a new transaction, like MetaMask does while its window is open. */
const createForgetfulWallet = ({ reader, session }: Protocol, memory: WalletMemory): Eip1193Provider =>
	({
		request: async ({ method, params }) =>
		{
			memory.requests.push(method)
			const latestBlock = await reader.getBlockNumber()
			if (method === "eth_getBalance" && memory.block > latestBlock) {
				throw createWalletError(`Received invalid block tag ${memory.block}. Latest block number is ${latestBlock}`)
			}
			if (method === "eth_getTransactionCount") return memory.count
			if (method === "eth_getTransactionReceipt" && latestBlock > memory.block) {
				memory.block = latestBlock
				memory.count = await reader.getTransactionCount(session.account)
			}

			return reader.send(method, Array.isArray(params) ? params : [])
		},
	})

describe("problems with the wallet", () =>
{
	it("after a restart are repaired by lifting the new blockchain above everything that the wallet remembers", withProtocol(async (protocol) =>
	{
		const { reader, session } = protocol
		const memory = createWalletMemory(500, 7)
		const wallet = createForgetfulWallet(protocol, memory)
		await catchUpWithWallet(wallet, session.account, reader)

		assert.equal(await reader.getBlockNumber(), 501)
		assert.ok(memory.count > 1_000_000_000)
		assert.equal(await reader.getTransactionCount(session.account), memory.count)
		assert.deepEqual(memory.requests, ["eth_getBalance", "eth_getTransactionCount", "eth_getTransactionReceipt"])
	}))

	it("are looked for before every transaction, but nothing happens when there are none", withProtocol(async (protocol) =>
	{
		const { reader, session } = protocol
		const memory = createWalletMemory(0, 0)
		const wallet = createForgetfulWallet(protocol, memory)
		await catchUpWithWallet(wallet, session.account, reader)
		const block = await reader.getBlockNumber()

		await catchUpWithWallet(wallet, session.account, reader)
		assert.equal(await reader.getBlockNumber(), block)
	}))

	it("are repaired when the account has sent transactions that the wallet does not know yet", withProtocol(async (protocol) =>
	{
		const { otherSession, reader, session } = protocol
		const memory = createWalletMemory(0, 0)
		const wallet = createForgetfulWallet(protocol, memory)
		await catchUpWithWallet(wallet, session.account, reader)
		const knownCount = memory.count

		await session.signer.sendTransaction({ to: otherSession.account })
		await catchUpWithWallet(wallet, session.account, reader)
		assert.equal(memory.count, knownCount + 1)
	}))

	it("are not repaired when the wallet remembers a much longer blockchain", withProtocol(async (protocol) =>
	{
		const wallet = createForgetfulWallet(protocol, createWalletMemory(20_000_000, 0))
		await assert.rejects(catchUpWithWallet(wallet, protocol.session.account, protocol.reader), /remembers another blockchain/)
	}))

	it("do not stop a transaction when the node cannot be changed", withProtocol(async (protocol) =>
	{
		const { reader, session } = protocol
		const answer = reader.send.bind(reader)
		reader.send = async (method, parameters) =>
		{
			if (method.startsWith("hardhat_")) throw new Error(`the method ${method} does not exist/is not available`)

			return answer(method, parameters)
		}
		const count = await reader.getTransactionCount(session.account)
		await catchUpWithWallet(createForgetfulWallet(protocol, createWalletMemory(500, 7)), session.account, reader)

		assert.equal(await reader.getTransactionCount(session.account), count)
	}))

	it("are repaired on local blockchains only", () =>
	{
		assert.deepEqual([31337, 1337, 1, 11_155_111].map(isLocalChain), [true, true, false, false])
	})

	it("are explained by their cause instead of the wrapping around it", () =>
	{
		assert.equal(describeError(createUnknownError("Nonce too high. Expected nonce to be 3 but got 45.")), OUT_OF_STEP)
		assert.equal(describeError(createUnknownError("BlockOutOfRangeError: block height is 10 but requested was 56")), OUT_OF_STEP)
		assert.equal(describeError(createUnknownError("Sender doesn't have enough funds to send tx.")), "Your account does not hold enough of the native currency to pay the network fee.")
		assert.equal(describeError(createUnknownError("Something nobody has thought of")), "The wallet reported: Something nobody has thought of")
		assert.match(describeError(createUnknownError("VM Exception while processing transaction")), /^The wallet reported: VM Exception/)
		assert.match(describeError({ code: -32603, message: "Internal JSON-RPC error.", data: { message: "reverted", data: "0x70f65caa" } }), /deadline/)
		assert.match(describeError(new TypeError("Failed to fetch")), /^The blockchain cannot be reached at/)
	})

	it("are explained when the contracts are older than the page or missing", withProtocol(async ({ deployment, reader }) =>
	{
		await requireContracts(deployment, reader)
		await assert.rejects(requireContracts({ ...deployment, UniswapV3NFTManagerAddress: ZeroAddress }, reader), /npm run deploy/)
		await assert.rejects(requireContracts({ ...deployment, UniswapV3NFTManagerAddress: deployment.UniswapV3FactoryAddress }, reader), /npm run deploy/)
		await assert.rejects(loadTokens([ZeroAddress], reader), (error) => /npm run deploy/.test(describeError(error)))
	}))

	it("are explained in words that everybody understands", () =>
	{
		assert.equal(describeError({ code: 4001, message: "User rejected the request." }), "You rejected the request in your wallet.")
		assert.equal(describeError(new Error("Connect your wallet first")), "Connect your wallet first")
		assert.equal(describeError("nothing but text"), "nothing but text")
	})
})
