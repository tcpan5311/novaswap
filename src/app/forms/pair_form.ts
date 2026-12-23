import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import { FEE_TIERS } from "../blockchain/fee_tiers"
import { getPairDecimals, hasPrice, isSameToken } from "../blockchain/models"
import type { Pool, Token, TokenPair } from "../blockchain/models"
import { clampSqrtRatio, priceToSqrtRatio } from "../math/price_math"
import { chooseToken } from "../utils/tokens"

export type TokenSlot = "first" | "second"

export interface PairForm {
	firstToken: Token | null
	secondToken: Token | null
	fee: number | null
	startingPrice: string
}

const NO_PRICE = 0n

/** Creates the form that describes a new pool. */
const createPairForm = (firstToken: Token | null, secondToken: Token | null, fee: number | null): PairForm =>
	({ firstToken, secondToken, fee, startingPrice: "" })

export const EMPTY_PAIR_FORM = createPairForm(null, null, null)

const pairFormSlice = createSlice({
	name: "pairForm",
	initialState: EMPTY_PAIR_FORM,
	reducers: {
		/** Puts a token into one of the two slots of the pair, for which the typed price does not count any more. */
		tokenChosen: (form, { payload }: PayloadAction<{ slot: TokenSlot, token: Token }>) =>
		{
			const isFirst = payload.slot === "first"
			const { chosen, other } = chooseToken(payload.token, isFirst ? form.firstToken : form.secondToken, isFirst ? form.secondToken : form.firstToken)
			form.firstToken = isFirst ? chosen : other
			form.secondToken = isFirst ? other : chosen
			form.startingPrice = ""
		},

		/** Stores the chosen fee tier. */
		feeChosen: (form, { payload }: PayloadAction<number>) =>
		{
			form.fee = payload
		},

		/** Stores the typed price of the new pool. */
		startingPriceTyped: (form, { payload }: PayloadAction<string>) =>
		{
			form.startingPrice = payload
		},
	},
})

export const { feeChosen, startingPriceTyped, tokenChosen } = pairFormSlice.actions
export const pairFormReducer = pairFormSlice.reducer

/** Returns the token with an address, or null when it is not among the given ones. */
const findToken = (address: string, tokens: Token[]): Token | null =>
{
	const match = tokens.find((token) => token.address.toLowerCase() === address.toLowerCase())

	return match ? match : null
}

/** Creates the form that a link describes with the addresses of two tokens and a fee, where everything that is wrong or missing stays empty. */
export const readPairForm = (addresses: string, fee: string, tokens: Token[]): PairForm =>
{
	const [firstToken, secondToken] = [...addresses.split(","), "", ""].map((address) => findToken(address, tokens))
	const isRepeated = firstToken !== null && secondToken !== null && isSameToken(firstToken, secondToken)
	const tier = FEE_TIERS.find((candidate) => String(candidate.fee) === fee)

	return createPairForm(firstToken, isRepeated ? null : secondToken, tier ? tier.fee : null)
}

/** Returns the price at which a pool starts, which is the typed one unless the pool has a price already, or zero as long as it is unknown. */
export const getStartingRatio = (pair: TokenPair | null, pool: Pool | null, startingPrice: string): bigint =>
{
	if (pair === null || pool === null) return NO_PRICE
	if (hasPrice(pool)) return pool.sqrtRatioX96

	return Number(startingPrice) > 0 ? clampSqrtRatio(priceToSqrtRatio(startingPrice, getPairDecimals(pair))) : NO_PRICE
}
