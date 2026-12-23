const Q32 = 2n ** 32n
const Q128 = 2n ** 128n
const MAX_UINT256 = 2n ** 256n - 1n
const RATIO_FACTORS = [
	0xfffcb933bd6fad37aa2d162d1a594001n,
	0xfff97272373d413259a46990580e213an,
	0xfff2e50f5f656932ef12357cf3c7fdccn,
	0xffe5caca7e10e4e61c3624eaa0941cd0n,
	0xffcb9843d60f6159c9db58835c926644n,
	0xff973b41fa98c081472e6896dfb254c0n,
	0xff2ea16466c96a3843ec78b326b52861n,
	0xfe5dee046a99a2a811c461f1969c3053n,
	0xfcbe86c7900a88aedcffc83b479aa3a4n,
	0xf987a7253ac413176f2b074cf7815e54n,
	0xf3392b0822b70005940c7a398e4b70f3n,
	0xe7159475a2c29b7443b29c7fa6e889d9n,
	0xd097f3bdfd2022b8845ad8f792aa5825n,
	0xa9f746462d870fdf8a65dc1f90e061e5n,
	0x70d869a156d2a1b890bb3df62baf32f7n,
	0x31be135f97d08fd981231505542fcfa6n,
	0x9aa508b5b7a84e1c677de54f3e99bc9n,
	0x5d6af8dedb81196699c329225ee604n,
	0x2216e584f5fa1ea926041bedfe98n,
	0x48a170391f7dc42444e8fa2n,
]

export const MIN_TICK = -887272
export const MAX_TICK = 887272
export const MIN_SQRT_RATIO = 4295128739n
export const MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342n

export interface TickRange {
	lowerTick: number
	upperTick: number
}

/** Creates a range between two ticks. */
export const createTickRange = (lowerTick: number, upperTick: number): TickRange =>
	({ lowerTick, upperTick })

/** Returns the square root price of a tick as a Q64.96 number, rounded up like the pool contract does. */
export const getSqrtRatioAtTick = (tick: number): bigint =>
{
	const distance = Math.abs(tick)
	if (!Number.isInteger(tick) || distance > MAX_TICK) throw new RangeError(`Tick ${tick} is outside the supported range`)

	const ratio = RATIO_FACTORS
		.filter((_, bit) => (distance & (1 << bit)) !== 0)
		.reduce((product, factor) => (product * factor) / Q128, Q128)
	const directedRatio = tick > 0 ? MAX_UINT256 / ratio : ratio

	return (directedRatio + Q32 - 1n) / Q32
}

/** Returns the highest tick whose square root price does not exceed the given one. */
export const getTickAtSqrtRatio = (sqrtRatioX96: bigint): number =>
{
	if (sqrtRatioX96 < MIN_SQRT_RATIO || sqrtRatioX96 >= MAX_SQRT_RATIO) throw new RangeError("The price is outside the supported range")

	let lowest = MIN_TICK
	let highest = MAX_TICK
	while (lowest < highest) {
		const middle = Math.ceil((lowest + highest) / 2)
		if (getSqrtRatioAtTick(middle) <= sqrtRatioX96) lowest = middle
		else highest = middle - 1
	}

	return lowest
}

/** Returns the tick closest to the given one at which a position can start or end. */
export const getNearestUsableTick = (tick: number, tickSpacing: number): number =>
{
	const nearest = Math.round(tick / tickSpacing) * tickSpacing
	if (nearest < MIN_TICK) return nearest + tickSpacing
	if (nearest > MAX_TICK) return nearest - tickSpacing

	return nearest
}

/** Returns the widest range that a pool with the given tick spacing supports. */
export const getFullRange = (tickSpacing: number): TickRange =>
	createTickRange(getNearestUsableTick(MIN_TICK, tickSpacing), getNearestUsableTick(MAX_TICK, tickSpacing))

/** Tells whether a range covers every price that a pool with the given tick spacing supports. */
export const isFullRange = (range: TickRange, tickSpacing: number): boolean =>
{
	const fullRange = getFullRange(tickSpacing)

	return range.lowerTick <= fullRange.lowerTick && range.upperTick >= fullRange.upperTick
}
