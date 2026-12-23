import type { Log, Provider } from "ethers"
import { createMemory } from "../utils/memory"

const SAMPLES = 32
const SMALLEST_SECTION = 1000

export interface Moment {
	time: number
	block: number
}

export interface LogFilter {
	address: string[]
	topics: (string | string[] | null)[]
}

interface Section {
	logs: Log[]
	lastBlock: number
}

const rememberTime = createMemory<number>()

/** Creates a point in time together with the latest block at that time. */
const createMoment = (time: number, block: number): Moment =>
	({ time, block })

/** Creates the events of some blocks together with the last one of these blocks. */
const createSection = (logs: Log[], lastBlock: number): Section =>
	({ logs, lastBlock })

/** Creates a search for the events of some contracts, where null stands for any value of a topic. */
export const createLogFilter = (address: string[], topics: LogFilter["topics"]): LogFilter =>
	({ address, topics })

/** Returns the current time, or the time of the latest block when the clock of the chain is ahead, with the number of that block. */
export const loadMoment = async (reader: Provider): Promise<Moment> =>
{
	const block = await reader.getBlock("latest")
	if (block === null) throw new Error("The blockchain has no blocks yet")

	return createMoment(Math.max(Math.floor(Date.now() / 1000), block.timestamp), block.number)
}

/** Returns numbers from the first to the last one at equal distances, or all of them when there are only a few. */
const pickSamples = (first: number, last: number): number[] =>
{
	const steps = Math.min(SAMPLES - 1, last - first)

	return Array.from({ length: steps + 1 }, (_, index) => steps === 0 ? first : first + Math.floor((last - first) * index / steps))
}

/** Finds the first block since a point in time by looking at several blocks of the remaining ones at once, again and again. */
export const findBlockSince = async (time: number, firstBlock: number, lastBlock: number, reader: Provider): Promise<number> =>
{
	if (firstBlock > lastBlock) return firstBlock

	const samples = pickSamples(firstBlock, lastBlock)
	const blocks = await Promise.all(samples.map((number) => reader.getBlock(number)))
	const match = blocks.findIndex((block) => block !== null && block.timestamp >= time)
	if (match === -1) return lastBlock + 1
	if (match === 0) return firstBlock

	const [lowest, highest] = [samples[match - 1] + 1, samples[match]]

	return lowest === highest ? highest : findBlockSince(time, lowest, highest, reader)
}

/** Loads the events at the beginning of a range of blocks, from as many of them as the node searches at once. */
const loadFirstSection = async (filter: LogFilter, firstBlock: number, lastBlock: number, reader: Provider): Promise<Section> =>
{
	try {
		return createSection(await reader.getLogs({ ...filter, fromBlock: firstBlock, toBlock: lastBlock }), lastBlock)
	} catch (error) {
		if (lastBlock - firstBlock < SMALLEST_SECTION) throw error

		return loadFirstSection(filter, firstBlock, Math.floor((firstBlock + lastBlock) / 2), reader)
	}
}

/** Loads the events in a range of blocks, where the first section shows how many blocks the node searches at once before the others follow side by side. */
export const loadLogs = async (filter: LogFilter, firstBlock: number, lastBlock: number, reader: Provider): Promise<Log[]> =>
{
	if (filter.address.length === 0 || firstBlock > lastBlock) return []

	const { lastBlock: end, logs } = await loadFirstSection(filter, firstBlock, lastBlock, reader)
	const size = end - firstBlock + 1
	const starts = Array.from({ length: Math.ceil((lastBlock - end) / size) }, (_, index) => end + 1 + index * size)
	const sections = await Promise.all(starts.map((start) => loadLogs(filter, start, Math.min(start + size - 1, lastBlock), reader)))

	return logs.concat(...sections)
}

/** Asks for the time of a block. */
const requestTime = async (blockHash: string, reader: Provider): Promise<number> =>
{
	const block = await reader.getBlock(blockHash)
	if (block === null) throw new Error("The blockchain does not know one of its blocks any more")

	return block.timestamp
}

/** Loads the time of the block that contains an event, which never changes for the hash of a block. */
export const loadLogTime = async ({ blockHash }: Log, reader: Provider): Promise<number> =>
	rememberTime(reader, blockHash, () => requestTime(blockHash, reader))
