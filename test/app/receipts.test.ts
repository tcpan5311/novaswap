import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther } from "ethers"
import type { Provider } from "ethers"
import { getTokenContract } from "../../src/app/blockchain/contracts"
import { waitForReceipt } from "../../src/app/blockchain/rpc"
import { withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const MANY = 100

/** Sends a transfer from the first user to the second one and returns the hash of its transaction. */
const sendTransfer = async ({ ether, otherSession, session }: Protocol): Promise<string> =>
{
	const { data, to } = await getTokenContract(ether.address, session.signer).transfer.populateTransaction(otherSession.account, parseEther("1"))

	return session.signer.sendUncheckedTransaction({ to, data, gasLimit: 200_000 })
}

/** Creates a connection that fails a number of times before it answers again. */
const createShakyReader = (reader: Provider, failures: { left: number }): Provider =>
	Object.create(reader, {
		getTransactionReceipt: {
			value: async (hash: string) =>
			{
				failures.left -= 1
				if (failures.left >= 0) throw new Error("socket hang up")

				return reader.getTransactionReceipt(hash)
			},
		},
	})

describe("receipts", () =>
{
	it("arrive when the block is added later, which no other block has to follow", withProtocol(async (protocol) =>
	{
		const { reader } = protocol
		await reader.send("evm_setAutomine", [false])
		const hash = await sendTransfer(protocol)
		const block = await reader.getBlockNumber()
		const waiting = waitForReceipt(hash, reader)
		await new Promise((resolve) => setTimeout(resolve, 200))
		await reader.send("evm_mine", [])

		const { blockNumber, status } = await waiting
		assert.deepEqual([blockNumber, status], [block + 1, 1])
	}))

	it("survive a connection that fails for a moment", withProtocol(async (protocol) =>
	{
		const { hash, status } = await waitForReceipt(await sendTransfer(protocol), createShakyReader(protocol.reader, { left: 3 }))
		assert.deepEqual([hash.length, status], [66, 1])
	}))

	it("are given up when the node stays away", withProtocol(async (protocol) =>
	{
		const hash = await sendTransfer(protocol)
		await assert.rejects(waitForReceipt(hash, createShakyReader(protocol.reader, { left: MANY })), /stopped answering/)
	}))
})
