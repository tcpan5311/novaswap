import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseEther } from "ethers"
import { getFactoryContract, getNftManagerContract } from "../../src/app/blockchain/contracts"
import { FEE_TIERS, getTickSpacing } from "../../src/app/blockchain/fee_tiers"
import { collectFees, withdrawLiquidity } from "../../src/app/blockchain/liquidity"
import { hasPrice } from "../../src/app/blockchain/models"
import type { Position } from "../../src/app/blockchain/models"
import { isEmptyPosition, loadOwnedPosition, loadPositions } from "../../src/app/blockchain/positions"
import { loadBalances } from "../../src/app/blockchain/tokens"
import { createTickRange, getFullRange, getNearestUsableTick, isFullRange } from "../../src/app/math/tick_math"
import { depositEther, loadEtherPool, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const FEE = 3000
const SLIPPAGE = 100
const RANGE = createTickRange(83580, 86580)

/** Loads the positions of the first user. */
const loadOwnPositions = async (protocol: Protocol): Promise<Position[]> =>
	loadPositions(protocol.session.account, protocol.deployment, protocol.reader)

/** Loads how much ETH the first user holds. */
const loadEtherBalance = async (protocol: Protocol): Promise<bigint> =>
{
	const balances = await loadBalances([protocol.ether.address], protocol.session.account, protocol.reader)

	return balances[protocol.ether.address]
}

describe("liquidity", () =>
{
	it("covers the full range when the user asks for it", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, getFullRange(getTickSpacing(FEE)), "10")

		const [position] = await loadOwnPositions(protocol)
		assert.deepEqual(position.range, createTickRange(-887220, 887220))
		assert.ok(isFullRange(position.range, getTickSpacing(FEE)))
		assert.equal(position.amounts.amount0, parseEther("10") - 1n)
	}))

	it("accepts custom ranges in every fee tier", withProtocol(async (protocol) =>
	{
		for (const { fee, tickSpacing } of FEE_TIERS) {
			const range = createTickRange(getNearestUsableTick(84000, tickSpacing), getNearestUsableTick(86100, tickSpacing))
			await depositEther(protocol, protocol.session, fee, range, "2")
		}

		const positions = await loadOwnPositions(protocol)
		assert.deepEqual(positions.map((position) => position.pool.id.fee), FEE_TIERS.map((tier) => tier.fee))
		assert.ok(positions.every((position) => position.liquidity > 0n))
	}))

	it("extends the existing position when the same range is used again", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "1")
		await depositEther(protocol, protocol.session, FEE, RANGE, "1")

		const positions = await loadOwnPositions(protocol)
		assert.equal(positions.length, 1)
		assert.equal(positions[0].amounts.amount0, parseEther("2") - 1n)
	}))

	it("keeps the positions of two owners in the same range apart", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "1")
		await depositEther(protocol, protocol.otherSession, FEE, RANGE, "3")

		const [position] = await loadOwnPositions(protocol)
		assert.equal(position.amounts.amount0, parseEther("1") - 1n)

		await withdrawLiquidity(protocol.session, position, 100, SLIPPAGE)
		const [closed] = await loadOwnPositions(protocol)
		assert.ok(isEmptyPosition(closed))
	}))

	it("shows fees before the liquidity changes and pays exactly that amount", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "10")
		await sellTokens(protocol, protocol.session, protocol.ether, protocol.usdc, "2")

		const [position] = await loadOwnPositions(protocol)
		assert.equal(position.fees.amount0, 5_999_999_999_999_999n)
		assert.equal(position.fees.amount1, 0n)

		const before = await loadEtherBalance(protocol)
		await collectFees(protocol.session, [position])
		assert.equal(await loadEtherBalance(protocol) - before, position.fees.amount0)

		const [collected] = await loadOwnPositions(protocol)
		assert.equal(collected.fees.amount0, 0n)
		assert.equal(collected.liquidity, position.liquidity)
	}))

	it("pays the fees of several positions in one transaction", withProtocol(async (protocol) =>
	{
		const { reader, session } = protocol
		await depositEther(protocol, session, FEE, RANGE, "10")
		await depositEther(protocol, session, FEE, getFullRange(getTickSpacing(FEE)), "10")
		await sellTokens(protocol, session, protocol.ether, protocol.usdc, "2")
		const positions = await loadOwnPositions(protocol)
		const [balance, count] = await Promise.all([loadEtherBalance(protocol), reader.getTransactionCount(session.account)])

		await collectFees(session, positions)
		assert.equal(await reader.getTransactionCount(session.account), count + 1)
		assert.equal(await loadEtherBalance(protocol) - balance, positions[0].fees.amount0 + positions[1].fees.amount0)
		assert.ok((await loadOwnPositions(protocol)).every(({ fees }) => fees.amount0 === 0n && fees.amount1 === 0n))
	}))

	it("removes the chosen share of a position", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "4")
		const [position] = await loadOwnPositions(protocol)

		await withdrawLiquidity(protocol.session, position, 25, SLIPPAGE)
		const [remaining] = await loadOwnPositions(protocol)
		assert.equal(remaining.liquidity, position.liquidity - position.liquidity / 4n)
	}))

	it("finds every position after another one has been destroyed", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.otherSession, FEE, RANGE, "1")
		await depositEther(protocol, protocol.session, FEE, RANGE, "1")
		const [other] = await loadPositions(protocol.otherSession.account, protocol.deployment, protocol.reader)
		await withdrawLiquidity(protocol.otherSession, other, 100, SLIPPAGE)
		const manager = getNftManagerContract(protocol.deployment.UniswapV3NFTManagerAddress, protocol.otherSession.signer)
		await manager.getFunction("burn").send(other.tokenId)

		const positions = await loadOwnPositions(protocol)
		assert.deepEqual(positions.map((position) => position.tokenId), ["1"])
	}))

	it("hides positions from everybody but their owner", withProtocol(async (protocol) =>
	{
		await depositEther(protocol, protocol.session, FEE, RANGE, "1")
		const { deployment, reader, session, otherSession } = protocol

		assert.ok(await loadOwnedPosition("0", session.account, deployment, reader))
		assert.equal(await loadOwnedPosition("0", otherSession.account, deployment, reader), null)
		assert.equal(await loadOwnedPosition("99", session.account, deployment, reader), null)
	}))

	it("completes a pool that was created without a price", withProtocol(async (protocol) =>
	{
		const factory = getFactoryContract(protocol.deployment.UniswapV3FactoryAddress, protocol.session.signer)
		await factory.createPool(protocol.ether.address, protocol.usdc.address, FEE)
		const unfinished = await loadEtherPool(protocol, FEE)
		assert.equal(unfinished.exists, true)
		assert.equal(hasPrice(unfinished), false)

		await depositEther(protocol, protocol.session, FEE, RANGE, "1")
		assert.ok(hasPrice(await loadEtherPool(protocol, FEE)))
	}))
})
