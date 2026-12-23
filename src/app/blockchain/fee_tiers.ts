export interface FeeTier {
	fee: number
	tickSpacing: number
	label: string
	description: string
}

/** Creates a fee tier that the factory supports. */
const createFeeTier = (fee: number, tickSpacing: number, label: string, description: string): FeeTier =>
	({ fee, tickSpacing, label, description })

export const FEE_TIERS = [
	createFeeTier(100, 1, "0.01%", "Best for very stable pairs."),
	createFeeTier(500, 10, "0.05%", "Best for stable pairs."),
	createFeeTier(3000, 60, "0.3%", "Best for most pairs."),
	createFeeTier(10000, 200, "1%", "Best for exotic pairs."),
]

/** Returns the distance between the usable ticks of a pool with the given fee. */
export const getTickSpacing = (fee: number): number =>
{
	const tier = FEE_TIERS.find((candidate) => candidate.fee === fee)
	if (!tier) throw new RangeError(`The fee ${fee} is not supported`)

	return tier.tickSpacing
}
