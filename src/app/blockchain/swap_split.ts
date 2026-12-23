import type { SwapPart } from "./models"
import { haveCommonPool } from "./routes"

const FULL_PERCENT = 100
const STARTS_PER_SHARE = 2
const PART_COUNTS = [2, 3, 4, 5, 6, 7]

export interface Offer {
	part: SwapPart
	value: bigint
}

interface Split {
	offers: Offer[]
	remainingPercent: number
}

/** Creates the offer of a route for a share of a swap, whose value after network fees is higher the better it is for the trader. */
export const createOffer = (part: SwapPart, value: bigint): Offer =>
	({ part, value })

/** Creates a split of a swap, of which a percentage may still be left over. */
const createSplit = (offers: Offer[], remainingPercent: number): Split =>
	({ offers, remainingPercent })

/** Returns what several offers are worth together. */
const getTotalValue = (offers: Offer[]): bigint =>
	offers.reduce((total, { value }) => total + value, 0n)

/** Groups offers by their share of the swap, the largest share first, and puts the best offer of each group in front. */
const rankOffers = (offers: Offer[]): Offer[][] =>
{
	const shares = [...new Set(offers.map(({ part }) => part.percent))].sort((share, other) => other - share)

	return shares.map((share) => offers
		.filter(({ part }) => part.percent === share)
		.sort((offer, other) => Number(offer.value < other.value) - Number(offer.value > other.value)))
}

/** Adds one more part to an unfinished split in every size up to that of its last part, always with the best route whose pools are still free. */
const extendSplit = ({ offers, remainingPercent }: Split, ranking: Offer[][]): Split[] =>
{
	const [lastOffer] = offers.slice(-1)
	const largestShare = Math.min(remainingPercent, lastOffer.part.percent)

	return ranking.filter(([{ part }]) => part.percent <= largestShare).flatMap((candidates) =>
	{
		const next = candidates.find(({ part }) => !offers.some((offer) => haveCommonPool(offer.part.route, part.route)))

		return next ? [createSplit([...offers, next], remainingPercent - next.part.percent)] : []
	})
}

/** Returns the more valuable of two complete lists of offers, where an empty one counts as missing. */
const chooseBetter = (best: Offer[], offers: Offer[]): Offer[] =>
	best.length === 0 || getTotalValue(offers) > getTotalValue(best) ? offers : best

/** Finds the most valuable way to split a swap by adding one more route at a time, until another one does not help any more. */
export const findBestSplit = (offers: Offer[]): Offer[] =>
{
	const ranking = rankOffers(offers)
	let best = ranking.filter(([{ part }]) => part.percent === FULL_PERCENT).flatMap((candidates) => candidates.slice(0, 1))
	let splits = ranking
		.flatMap((candidates) => candidates.slice(0, STARTS_PER_SHARE))
		.map((offer) => createSplit([offer], FULL_PERCENT - offer.part.percent))

	for (const count of PART_COUNTS) {
		if (count > 2 && best.length > 0 && best.length < count - 1) return best

		const longerSplits = splits.flatMap((split) => extendSplit(split, ranking))
		best = longerSplits
			.filter(({ remainingPercent }) => remainingPercent === 0)
			.reduce((better, split) => chooseBetter(better, split.offers), best)
		splits = longerSplits.filter(({ remainingPercent }) => remainingPercent > 0)
	}

	return best
}
