import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ContractFactory, MaxUint256, ZeroAddress, parseEther } from "ethers"
import type { Eip1193Provider, JsonRpcSigner } from "ethers"
import { artifacts } from "hardhat"
import { sendBatch } from "../../src/app/blockchain/batches"
import { getTokenContract } from "../../src/app/blockchain/contracts"
import { describeError } from "../../src/app/blockchain/errors"
import { cancelOrder, createOrderRequest, placeOrder } from "../../src/app/blockchain/limit_orders"
import { addToPosition, collectFees, createDepositRequest, withdrawLiquidity } from "../../src/app/blockchain/liquidity"
import type { Token } from "../../src/app/blockchain/models"
import { loadPositions } from "../../src/app/blockchain/positions"
import { createSession } from "../../src/app/blockchain/session"
import type { BatchSender, Session } from "../../src/app/blockchain/session"
import { loadToken } from "../../src/app/blockchain/tokens"
import { createTransferRequest, transferTokens } from "../../src/app/blockchain/transfers"
import { getDepositAmounts } from "../../src/app/math/liquidity_math"
import { openPool, refuseBatches, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const DAY = 86_400
const FEE = 3000
const SLIPPAGE = 100
const DEADLINE_MINUTES = 30
const CHAIN_ID = 31337
const HASH = "0x5e1a5a1c6b7c9d0f5e1a5a1c6b7c9d0f5e1a5a1c6b7c9d0f5e1a5a1c6b7c9d0f"
const CALLS = [{ to: ZeroAddress, data: "0x" }]

interface Confirmations {
	transactions: number
	signatures: number
	batches: number
}

/** Creates the count of everything that a user has confirmed in the wallet. */
const createConfirmations = (transactions: number, signatures: number, batches: number): Confirmations =>
	({ transactions, signatures, batches })

/** Creates a session of the first user that counts what the user has to confirm. */
const createCountingSession = ({ deployment, reader, session }: Protocol, confirmations: Confirmations, sendCalls: BatchSender): Session =>
{
	const signer: JsonRpcSigner = Object.create(session.signer, {
		sendUncheckedTransaction: {
			value: async (request: Parameters<JsonRpcSigner["sendUncheckedTransaction"]>[0]) =>
			{
				confirmations.transactions += 1

				return session.signer.sendUncheckedTransaction(request)
			},
		},
		signTypedData: {
			value: async (...parameters: Parameters<JsonRpcSigner["signTypedData"]>) =>
			{
				confirmations.signatures += 1

				return session.signer.signTypedData(...parameters)
			},
		},
	})

	return createSession(session.account, deployment, reader, signer, sendCalls, DEADLINE_MINUTES)
}

/** Creates a token that does not trust the protocol, holds some of it for the first user and opens its pool with USDC. */
const createForeignToken = async (protocol: Protocol, name: string, parameters: unknown[]): Promise<Token> =>
{
	const { reader, session, usdc } = protocol
	const { abi, bytecode } = await artifacts.readArtifact(name)
	const contract = await new ContractFactory(abi, bytecode, session.signer).deploy(...parameters)
	await contract.waitForDeployment()
	await contract.getFunction("mint").send(session.account, parseEther("1000"))
	const token = await loadToken(await contract.getAddress(), reader)
	await openPool(protocol, token, usdc, FEE, 2, "100")
	await getTokenContract(token.address, session.signer).approve(protocol.deployment.UniswapV3NFTManagerAddress, 0n)

	return token
}

/** Loads how much of a token the manager may spend for the first user. */
const loadAllowance = async ({ deployment, reader, session }: Protocol, token: Token): Promise<bigint> =>
	getTokenContract(token.address, reader).allowance(session.account, deployment.UniswapV3ManagerAddress)

/** Creates a wallet that answers every request with the next prepared answer, where errors are thrown, and remembers the requests. */
const createScriptedWallet = (answers: unknown[], requests: string[]): Eip1193Provider =>
	({
		request: async ({ method }) =>
		{
			requests.push(method)
			const answer = answers.shift()
			if (answer instanceof Error) throw answer

			return answer
		},
	})

/** Creates the error of a wallet with a code. */
const createWalletError = (code: number, message: string): Error =>
	Object.assign(new Error(message), { code })

/** Creates the answer of a wallet that has a given ability to send several calls at once. */
const createCapabilities = (status: string): unknown =>
	({ "0x7a69": { atomic: { status } } })

describe("confirmations", () =>
{
	it("are asked for once per operation with the tokens of the application", withProtocol(async (protocol) =>
	{
		const { deployment, ether, otherSession, pair, reader, usdc } = protocol
		const confirmations = createConfirmations(0, 0, 0)
		const session = createCountingSession(protocol, confirmations, refuseBatches)
		const countingProtocol = { ...protocol, session }

		await openPool(countingProtocol, ether, usdc, FEE, 5000, "10")
		assert.deepEqual(confirmations, createConfirmations(1, 0, 0))

		await sellTokens(protocol, session, ether, usdc, "1")
		assert.deepEqual(confirmations, createConfirmations(2, 0, 0))

		const [position] = await loadPositions(session.account, deployment, reader)
		const amounts = getDepositAmounts(position.pool.sqrtRatioX96, position.range, "token0", parseEther("1"))
		await addToPosition(session, position.tokenId, createDepositRequest(pair, FEE, position.range, amounts, position.pool.sqrtRatioX96, SLIPPAGE))
		assert.deepEqual(confirmations, createConfirmations(3, 0, 0))

		await collectFees(session, [position])
		assert.deepEqual(confirmations, createConfirmations(4, 0, 0))

		await withdrawLiquidity(session, position, 50, SLIPPAGE)
		assert.deepEqual(confirmations, createConfirmations(5, 0, 0))

		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("9000"), DAY))
		await cancelOrder(session, "0")
		assert.deepEqual(confirmations, createConfirmations(7, 0, 0))

		await transferTokens(session, createTransferRequest(ether, otherSession.account, parseEther("1")))
		assert.deepEqual(confirmations, createConfirmations(8, 0, 0))
	}))

	it("include a signature in place of an approval the first time that a foreign token is spent", withProtocol(async (protocol) =>
	{
		const token = await createForeignToken(protocol, "DemoToken", ["Foreign", "FOR", 18, []])
		const confirmations = createConfirmations(0, 0, 0)
		const session = createCountingSession(protocol, confirmations, refuseBatches)

		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, token, protocol.usdc, "1")
		assert.deepEqual(confirmations, createConfirmations(1, 1, 0))
		assert.equal(await loadAllowance(protocol, token), MaxUint256)

		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, token, protocol.usdc, "1")
		assert.deepEqual(confirmations, createConfirmations(2, 1, 0))
	}))

	it("include a single approval for a foreign token that accepts no signatures", withProtocol(async (protocol) =>
	{
		const token = await createForeignToken(protocol, "PlainToken", ["Plain", "PLAIN"])
		const confirmations = createConfirmations(0, 0, 0)
		const session = createCountingSession(protocol, confirmations, refuseBatches)

		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, token, protocol.usdc, "1")
		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, token, protocol.usdc, "1")
		assert.deepEqual(confirmations, createConfirmations(3, 0, 0))
	}))

	it("are reduced to one for foreign tokens when the wallet sends several calls at once, which approve no more than needed", withProtocol(async (protocol) =>
	{
		const token = await createForeignToken(protocol, "PlainToken", ["Plain", "PLAIN"])
		const confirmations = createConfirmations(0, 0, 0)
		const session = createCountingSession(protocol, confirmations, async (calls) =>
		{
			confirmations.batches += 1
			const hashes: string[] = []
			for (const { data, to } of calls) {
				hashes.push(await protocol.session.signer.sendUncheckedTransaction({ data, to }))
			}

			return hashes[hashes.length - 1]
		})

		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, token, protocol.usdc, "1")
		await sellTokens({ ...protocol, tokens: [token, protocol.usdc] }, session, protocol.usdc, token, "1")
		assert.deepEqual(confirmations, createConfirmations(1, 0, 1))
		assert.equal(await loadAllowance(protocol, token), 0n)
	}))
})

describe("batches", () =>
{
	it("return the hash of their transaction as soon as the wallet has completed them", async () =>
	{
		const requests: string[] = []
		const answers = [createCapabilities("ready"), { id: "0x1" }, { status: 100 }, { status: 200, receipts: [{ transactionHash: HASH }] }]

		assert.equal(await sendBatch(createScriptedWallet(answers, requests), ZeroAddress, CHAIN_ID, CALLS), HASH)
		assert.deepEqual(requests, ["wallet_getCapabilities", "wallet_sendCalls", "wallet_getCallsStatus", "wallet_getCallsStatus"])
	})

	it("are not sent when the wallet does not support them on the chain or its user does not want them", async () =>
	{
		const wallets = [
			[createCapabilities("unsupported")],
			[{ "0x1": { atomic: { status: "supported" } } }],
			[createWalletError(-32601, "The method does not exist")],
			[createCapabilities("ready"), createWalletError(5750, "User rejected the upgrade")],
		]
		for (const answers of wallets) {
			assert.equal(await sendBatch(createScriptedWallet(answers, []), ZeroAddress, CHAIN_ID, CALLS), null)
		}
	})

	it("report when the user rejects them or when they fail", async () =>
	{
		const rejected = createScriptedWallet([createCapabilities("supported"), createWalletError(4001, "User rejected the request.")], [])
		await assert.rejects(sendBatch(rejected, ZeroAddress, CHAIN_ID, CALLS), (error) => describeError(error) === "You rejected the request in your wallet.")

		const failed = createScriptedWallet([createCapabilities("supported"), { id: "0x1" }, { status: 500 }], [])
		await assert.rejects(sendBatch(failed, ZeroAddress, CHAIN_ID, CALLS), /could not complete/)

		const lost = createScriptedWallet([createCapabilities("supported"), { id: "0x1" }, createWalletError(5730, "Unknown bundle")], [])
		await assert.rejects(sendBatch(lost, ZeroAddress, CHAIN_ID, CALLS), /Unknown bundle/)
	})
})
