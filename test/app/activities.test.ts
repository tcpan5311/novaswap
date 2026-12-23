import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ZeroAddress, parseEther } from "ethers"
import { createTokenSum, loadActivities } from "../../src/app/blockchain/activities"
import type { Activity, ActivityKind, TokenSum } from "../../src/app/blockchain/activities"
import { getNftManagerContract } from "../../src/app/blockchain/contracts"
import { createLogFilter, findBlockSince, loadLogs } from "../../src/app/blockchain/history"
import { cancelOrder, createOrderRequest, placeOrder } from "../../src/app/blockchain/limit_orders"
import { collectFees, withdrawLiquidity } from "../../src/app/blockchain/liquidity"
import { createToken } from "../../src/app/blockchain/models"
import { loadPositions } from "../../src/app/blockchain/positions"
import { createTransferRequest, transferTokens } from "../../src/app/blockchain/transfers"
import { fillOrders, findFiller } from "../../src/app/server/order_filler"
import {
	formatActivityAmounts,
	formatAge,
	formatCounterparty,
	getActivityLabel,
	getExplorerPage,
	getReferenceTime,
	matchesActivity,
} from "../../src/app/utils/activities"
import { formatTokenAmount } from "../../src/app/utils/formatting"
import { openPool, passTime, sellTokens, withProtocol } from "../helpers/protocol_fixture"
import type { Protocol } from "../helpers/protocol_fixture"

const DAY = 86_400
const FEE = 3000
const SLIPPAGE = 100
const ETHER = createToken("0x0000000000000000000000000000000000000001", "Ether", "ETH", 18)
const DOLLAR = createToken("0x0000000000000000000000000000000000000002", "USDC", "USDC", 18)

/** Loads what the first user has done since a block. */
const loadOwnActivities = async ({ deployment, reader, session }: Protocol, firstBlock: number): Promise<Activity[]> =>
	loadActivities(session.account, firstBlock, await reader.getBlockNumber(), deployment, reader)

/** Writes amounts with their symbols. */
const writeSums = (sums: TokenSum[]): string[] =>
	sums.map(({ amount, token }) => formatTokenAmount(amount, token))

/** Writes the kind and the amounts of an activity. */
const summarize = ({ kind, paid, received, tokenId }: Activity): string[] =>
	[kind, writeSums(paid).join(" + "), writeSums(received).join(" + "), tokenId]

/** Creates something that a user has done at a time, without a position and without another account. */
const createActivity = (kind: ActivityKind, time: number, paid: TokenSum[], received: TokenSum[]): Activity =>
	({ hash: `0xhash${time}`, block: time, time, kind, paid, received, tokenId: "", counterparty: "" })

describe("activities", () =>
{
	it("begin with the tokens that an account has received", withProtocol(async (protocol) =>
	{
		const { deployment, otherSession, session } = protocol
		const own = await loadOwnActivities(protocol, deployment.DeploymentBlock)
		assert.deepEqual(own.map(({ kind }) => kind), ["send", "send", "send", "receive", "receive", "receive"])
		assert.deepEqual(summarize(own[5]), ["receive", "", "1000000 ETH", ""])
		assert.equal(own[5].counterparty, ZeroAddress)
		assert.equal(own[0].counterparty, otherSession.account)

		const others = await loadOwnActivities({ ...protocol, session: otherSession }, deployment.DeploymentBlock)
		assert.deepEqual(others.map(({ counterparty, kind }) => [kind, counterparty]), Array.from({ length: 3 }, () => ["receive", session.account]))
	}))

	it("describe what a user has done with liquidity, swaps and transfers", withProtocol(async (protocol) =>
	{
		const { deployment, ether, otherSession, reader, session, usdc } = protocol
		const firstBlock = await reader.getBlockNumber() + 1
		await openPool(protocol, ether, usdc, FEE, 5000, "10")
		await openPool(protocol, ether, usdc, FEE, 5000, "10")
		const { amountOut } = await sellTokens(protocol, session, ether, usdc, "1")
		const [position] = await loadPositions(session.account, deployment, reader)
		await collectFees(session, [position])
		await withdrawLiquidity(session, position, 50, SLIPPAGE)
		await transferTokens(session, createTransferRequest(ether, otherSession.account, parseEther("2")))
		await getNftManagerContract(deployment.UniswapV3NFTManagerAddress, session.signer).getFunction("transferFrom").send(session.account, otherSession.account, "0")

		const activities = (await loadOwnActivities(protocol, firstBlock)).reverse()
		assert.deepEqual(activities.map(({ kind, tokenId }) => [kind, tokenId]), [
			["create", "0"],
			["add", "0"],
			["swap", ""],
			["collect", "0"],
			["remove", "0"],
			["send", ""],
			["send", "0"],
		])
		assert.deepEqual(summarize(activities[2]), ["swap", "1 ETH", formatTokenAmount(amountOut, usdc), ""])
		assert.deepEqual(summarize(activities[3]), ["collect", "", formatTokenAmount(position.fees.amount0, ether), "0"])
		assert.deepEqual([activities[4].paid.length, activities[4].received.length], [0, 2])
		assert.deepEqual([...summarize(activities[5]), activities[5].counterparty], ["send", "2 ETH", "", "", otherSession.account])
		assert.ok(activities.every(({ time }, index) => index === 0 || time >= activities[index - 1].time))
	}))

	it("describe limit orders by what they sell and ask for", withProtocol(async (protocol) =>
	{
		const { deployment, ether, reader, session, usdc } = protocol
		await openPool(protocol, ether, usdc, FEE, 5000, "50")
		const firstBlock = await reader.getBlockNumber() + 1
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("6000"), DAY))
		await cancelOrder(session, "0")
		await placeOrder(session, createOrderRequest(ether, usdc, parseEther("1"), parseEther("4800"), DAY))
		const filler = await findFiller(deployment.ChainId, reader)
		assert.ok(filler)
		assert.equal(await fillOrders(deployment, filler, reader), 1)

		const [filled, ...others] = await loadOwnActivities(protocol, firstBlock)
		assert.deepEqual(others.map(summarize), [
			["place", "1 ETH", "4800 USDC", ""],
			["cancel", "1 ETH", "6000 USDC", ""],
			["place", "1 ETH", "6000 USDC", ""],
		])
		assert.equal(filled.kind, "fill")
		assert.deepEqual(writeSums(filled.paid), ["1 ETH"])
		assert.ok(filled.received[0].amount > parseEther("4800"))
	}))
})

describe("history", () =>
{
	it("finds the first block since any point in time", withProtocol(async ({ reader, ...protocol }) =>
	{
		for (const seconds of Array.from({ length: 80 }, (_, index) => index % 7 + 1)) {
			await passTime({ reader, ...protocol }, seconds)
		}
		const lastBlock = await reader.getBlockNumber()
		const blocks = await Promise.all(Array.from({ length: lastBlock + 1 }, (_, index) => reader.getBlock(index)))
		const times = blocks.map((block) => block === null ? 0 : block.timestamp)

		for (const time of [0, times[0], times[1], times[40] - 1, times[40], times[40] + 1, times[lastBlock], times[lastBlock] + 1]) {
			const expected = times.findIndex((blockTime) => blockTime >= time)
			assert.equal(await findBlockSince(time, 0, lastBlock, reader), expected === -1 ? lastBlock + 1 : expected)
		}
		assert.equal(await findBlockSince(times[10], 20, lastBlock, reader), 20)
		assert.equal(await findBlockSince(0, 5, 4, reader), 5)
	}))

	it("is searched in smaller sections when a node refuses to look at many blocks at once", withProtocol(async ({ deployment, reader }) =>
	{
		const search = createLogFilter([deployment.EthereumAddress], [])
		const expected = await loadLogs(search, 0, await reader.getBlockNumber(), reader)
		await reader.send("hardhat_mine", ["0x1f40"])
		const lastBlock = await reader.getBlockNumber()
		const answer = reader.getLogs.bind(reader)
		reader.getLogs = async (filter) =>
		{
			if ("fromBlock" in filter && Number(filter.toBlock) - Number(filter.fromBlock) > 3000) throw new Error("query exceeds max block range")

			return answer(filter)
		}

		assert.ok(expected.length > 0)
		const logs = await loadLogs(search, 0, lastBlock, reader)
		assert.deepEqual(logs.map(({ transactionHash }) => transactionHash), expected.map(({ transactionHash }) => transactionHash))
		const attempts: number[] = []
		reader.getLogs = async () =>
		{
			attempts.push(attempts.length)
			throw new Error("no logs here")
		}
		await assert.rejects(loadLogs(search, 0, lastBlock, reader), /no logs here/)
		assert.ok(attempts.length < 6, "a node that never answers is not flooded with requests")
	}))
})

describe("texts of activities", () =>
{
	const ether = createTokenSum(ETHER, parseEther("1.23456"))
	const dollars = createTokenSum(DOLLAR, parseEther("5000"))
	const swap = createActivity("swap", 100, [ether], [dollars])
	const deposit = createActivity("add", 200, [ether, dollars], [])
	const transfer = { ...createActivity("send", 300, [], []), tokenId: "7", counterparty: "0xFriend" }

	it("name the kind and the amounts", () =>
	{
		assert.deepEqual([swap, deposit, transfer].map(getActivityLabel), ["Swap", "Liquidity added", "Sent"])
		assert.deepEqual([swap, deposit, transfer].map(formatActivityAmounts), ["1.2345 ETH → 5,000 USDC", "1.2345 ETH + 5,000 USDC", "Position #7"])
		assert.equal(formatActivityAmounts(createActivity("cancel", 1, [], [])), "")
		assert.deepEqual([swap, transfer, { ...transfer, kind: "receive" as const }].map(formatCounterparty), ["", "to 0xfrie...iend", "from 0xfrie...iend"])
	})

	it("are found by group, token, account and transaction", () =>
	{
		assert.deepEqual([swap, deposit, transfer].map((activity) => matchesActivity(activity, "all", " ")), [true, true, true])
		assert.deepEqual([swap, deposit, transfer].map((activity) => matchesActivity(activity, "liquidity", "")), [false, true, false])
		assert.deepEqual([swap, deposit, transfer].map((activity) => matchesActivity(activity, "all", "usdc")), [true, true, false])
		assert.deepEqual([swap, deposit, transfer].map((activity) => matchesActivity(activity, "transfers", "0xfriend")), [false, false, true])
		assert.deepEqual([swap, deposit, transfer].map((activity) => matchesActivity(activity, "all", "HASH100")), [true, false, false])
	})

	it("tell the age in the largest unit that fits", () =>
	{
		const ages = [0, 59, 60, 7199, 7200, 2 * DAY].map((age) => formatAge(1_000_000 - age, 1_000_000))
		assert.deepEqual(ages, ["Just now", "Just now", "1 minute ago", "1 hour ago", "2 hours ago", "2 days ago"])
		assert.equal(getReferenceTime([swap, deposit], 150), 200, "the clock of the chain is ahead")
		assert.equal(getReferenceTime([swap, deposit], 1000), 1000)
	})

	it("lead to a block explorer on public networks only", () =>
	{
		assert.equal(getExplorerPage("0x12", 11_155_111), "https://sepolia.etherscan.io/tx/0x12")
		assert.equal(getExplorerPage("0x12", 31_337), "")
	})
})
