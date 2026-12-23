import { zeroPadValue } from "ethers"
import type { Interface, Log, LogDescription, Provider } from "ethers"
import { factoryInterface, limitOrdersInterface, nftManagerInterface, tokenInterface } from "./contracts"
import { createLogFilter, findBlockSince, loadLogTime, loadLogs, loadMoment } from "./history"
import type { LogFilter } from "./history"
import { createPoolIds, getTokenAddresses } from "./models"
import type { Deployment, Token } from "./models"
import { getPoolAddress } from "./pools"
import { loadTokens } from "./tokens"

export type ActivityKind = "swap" | "send" | "receive" | "create" | "add" | "remove" | "collect" | "place" | "fill" | "cancel"

export interface TokenSum {
	token: Token
	amount: bigint
}

export interface Activity {
	hash: string
	block: number
	time: number
	kind: ActivityKind
	paid: TokenSum[]
	received: TokenSum[]
	tokenId: string
	counterparty: string
}

interface TransactionEvents {
	hash: string
	block: number
	time: number
	transfers: LogDescription[]
	positionEvents: LogDescription[]
	orderEvents: LogDescription[]
	creations: LogDescription[]
	sums: TokenSum[]
}

const NO_POSITION = ""
const NO_ADDRESS = ""
const USER_BYTES = 32
const OWN_SEARCHES = 3
const SECONDS_PER_DAY = 86_400
const ORDER_KINDS = new Map<string, ActivityKind>([["PlaceOrder", "place"], ["FillOrder", "fill"], ["CancelOrder", "cancel"]])

/** Returns the topics of the events of a contract with the given names. */
const getTopics = (contractInterface: Interface, names: string[]): string[] =>
	names.map((name) => contractInterface.getEvent(name)).filter((event) => event !== null).map(({ topicHash }) => topicHash)

const TRANSFER_TOPICS = getTopics(tokenInterface, ["Transfer"])
const ORDER_TOPICS = getTopics(limitOrdersInterface, [...ORDER_KINDS.keys()])
const LIQUIDITY_TOPICS = getTopics(nftManagerInterface, ["AddLiquidity", "RemoveLiquidity"])
const CREATION_TOPICS = getTopics(factoryInterface, ["PoolCreated"])

/** Creates an amount of a token. */
export const createTokenSum = (token: Token, amount: bigint): TokenSum =>
	({ token, amount })

/** Creates the searches that find the events of an account, followed by the ones that explain what else has happened in the same transactions. */
const createSearches = (account: string, deployment: Deployment): LogFilter[] =>
{
	const user = zeroPadValue(account, USER_BYTES)
	const assets = [...getTokenAddresses(deployment), deployment.UniswapV3NFTManagerAddress]

	return [
		createLogFilter(assets, [TRANSFER_TOPICS, user]),
		createLogFilter(assets, [TRANSFER_TOPICS, null, user]),
		createLogFilter([deployment.UniswapV3LimitOrdersAddress], [ORDER_TOPICS, null, user]),
		createLogFilter([deployment.UniswapV3NFTManagerAddress], [LIQUIDITY_TOPICS]),
		createLogFilter([deployment.UniswapV3FactoryAddress], [CREATION_TOPICS]),
	]
}

/** Puts the events of every transaction together in their order, where an event that was found twice counts once. */
const groupLogs = (logs: Log[]): Log[][] =>
{
	const groups = new Map<string, Map<number, Log>>()
	for (const log of logs) {
		const known = groups.get(log.transactionHash)
		groups.set(log.transactionHash, (known ? known : new Map<number, Log>()).set(log.index, log))
	}

	return [...groups.values()].map((group) => [...group.values()].sort((log, other) => log.index - other.index))
}

/** Reads the events of one contract. */
const readEvents = (logs: Log[], address: string, contractInterface: Interface): LogDescription[] =>
	logs.filter((log) => log.address === address).map((log) => contractInterface.parseLog(log)).filter((event) => event !== null)

/** Returns an amount that counts, or nothing. */
const countIf = (counts: boolean, amount: bigint): bigint =>
	counts ? amount : 0n

/** Returns how much of every token an account has received in a transaction, which is negative when it has paid, without the tokens that have not changed. */
const sumTransfers = (logs: Log[], account: string, tokens: Token[]): TokenSum[] =>
	tokens
		.map((token) => createTokenSum(token, readEvents(logs, token.address, tokenInterface)
			.map(({ args }) => countIf(args.to === account, args.value) - countIf(args.from === account, args.value))
			.reduce((total, amount) => total + amount, 0n)))
		.filter(({ amount }) => amount !== 0n)

/** Reads everything that has happened in a transaction. */
const readTransaction = async (logs: Log[], account: string, tokens: Token[], deployment: Deployment, reader: Provider): Promise<TransactionEvents> =>
{
	const positionEvents = readEvents(logs, deployment.UniswapV3NFTManagerAddress, nftManagerInterface)

	return {
		hash: logs[0].transactionHash,
		block: logs[0].blockNumber,
		time: await loadLogTime(logs[0], reader),
		transfers: tokens.flatMap(({ address }) => readEvents(logs, address, tokenInterface)).concat(positionEvents.filter(({ name }) => name === "Transfer")),
		positionEvents,
		orderEvents: readEvents(logs, deployment.UniswapV3LimitOrdersAddress, limitOrdersInterface),
		creations: readEvents(logs, deployment.UniswapV3FactoryAddress, factoryInterface),
		sums: sumTransfers(logs, account, tokens),
	}
}

/** Returns what a transaction was good for, judged by its events and by what the user has paid and received. */
const getKind = ({ creations, orderEvents, positionEvents, sums, transfers }: TransactionEvents, account: string, poolAddresses: string[]): ActivityKind =>
{
	const [orderKind] = orderEvents.map(({ name }) => ORDER_KINDS.get(name))
	if (orderKind) return orderKind
	if (creations.length > 0) return "create"
	if (positionEvents.some(({ name }) => name === "AddLiquidity")) return "add"

	const removals = positionEvents.filter(({ name }) => name === "RemoveLiquidity")
	if (removals.length > 0) return removals.some(({ args }) => args.liquidity > 0n) ? "remove" : "collect"
	if (sums.some(({ amount }) => amount < 0n) && sums.some(({ amount }) => amount > 0n)) return "swap"
	if (transfers.every(({ args }) => args.from === account)) return "send"

	return transfers.some(({ args }) => poolAddresses.includes(args.from)) ? "collect" : "receive"
}

/** Returns the account at the other end of a transfer, or an empty text when no other account was involved. */
const getCounterparty = (kind: ActivityKind, { transfers }: TransactionEvents): string =>
{
	if (kind === "send") return transfers[0].args.to

	return kind === "receive" ? transfers[0].args.from : NO_ADDRESS
}

/** Returns the amounts that an order sells and asks for, or none when the order was placed before the searched period. */
const getOrderSums = (order: LogDescription | null, tokens: Token[]): TokenSum[] =>
	order === null
		? []
		: tokens
			.map((token) => createTokenSum(
				token,
				countIf(token.address === order.args.tokenOut, order.args.minAmountOut) - countIf(token.address === order.args.tokenIn, order.args.amountIn),
			))
			.filter(({ amount }) => amount !== 0n)

/** Describes a transaction in the words of the application, where orders that are only placed or cancelled show what they were meant to trade. */
const describeTransaction = (
	events: TransactionEvents,
	account: string,
	poolAddresses: string[],
	placements: LogDescription[],
	tokens: Token[],
): Activity =>
{
	const { block, hash, orderEvents, positionEvents, sums, time } = events
	const kind = getKind(events, account, poolAddresses)
	const [placement] = placements.filter(({ args }) => orderEvents.some((event) => event.args.orderId === args.orderId))
	const [tokenId] = positionEvents.map(({ args, name }) => String(name === "Transfer" ? args.id : args.tokenId))
	const amounts = kind === "place" || kind === "cancel" ? getOrderSums(placement ? placement : null, tokens) : sums

	return {
		hash,
		block,
		time,
		kind,
		paid: amounts.filter(({ amount }) => amount < 0n).map(({ amount, token }) => createTokenSum(token, -amount)),
		received: amounts.filter(({ amount }) => amount > 0n),
		tokenId: tokenId ? tokenId : NO_POSITION,
		counterparty: getCounterparty(kind, events),
	}
}

/** Loads everything that an account has done with the tokens and the contracts of the application in a range of blocks, the latest first. */
export const loadActivities = async (
	account: string,
	firstBlock: number,
	lastBlock: number,
	deployment: Deployment,
	reader: Provider,
): Promise<Activity[]> =>
{
	const addresses = getTokenAddresses(deployment)
	const [tokens, ...answers] = await Promise.all([
		loadTokens(addresses, reader),
		...createSearches(account, deployment).map((search) => loadLogs(search, firstBlock, lastBlock, reader)),
	])
	const ownHashes = new Set(answers.slice(0, OWN_SEARCHES).flat().map(({ transactionHash }) => transactionHash))
	const groups = groupLogs(answers.flat().filter(({ transactionHash }) => ownHashes.has(transactionHash)))
	const transactions = await Promise.all(groups.map((logs) => readTransaction(logs, account, tokens, deployment, reader)))

	const poolAddresses = createPoolIds(addresses).map((id) => getPoolAddress(id, deployment))
	const placements = transactions.flatMap(({ orderEvents }) => orderEvents.filter(({ name }) => name === "PlaceOrder"))

	return transactions
		.map((events) => describeTransaction(events, account, poolAddresses, placements, tokens))
		.sort((activity, other) => other.block - activity.block)
}

/** Loads everything that an account has done in a number of days. */
export const loadRecentActivities = async (account: string, days: number, deployment: Deployment, reader: Provider): Promise<Activity[]> =>
{
	const { block, time } = await loadMoment(reader)
	const firstBlock = await findBlockSince(time - days * SECONDS_PER_DAY, deployment.DeploymentBlock, block, reader)

	return loadActivities(account, firstBlock, block, deployment, reader)
}
