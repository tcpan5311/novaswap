import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import { getTickSpacing } from "../blockchain/fee_tiers"
import { getPairDecimals } from "../blockchain/models"
import type { TokenPair } from "../blockchain/models"
import type { PairSide } from "../math/liquidity_math"
import { sqrtRatioToPrice } from "../math/price_math"
import { getFullRange } from "../math/tick_math"
import { EMPTY_DEPOSIT, createDepositForm, createDepositTarget } from "./deposit_form"
import type { DepositForm, DepositTarget } from "./deposit_form"
import { EMPTY_PRICE_RANGE, getDefaultRange, getRangeTicks, movePrice, settleRange, stepPrice, typePrice } from "./price_range"
import type { PriceBound, PriceRange } from "./price_range"

export type RangeType = "full_range" | "custom_range"

export interface RangeForm {
	rangeType: RangeType
	priceRange: PriceRange
	deposit: DepositForm
}

/** Creates the form for the range and the deposit of a new position. */
const createRangeForm = (priceRange: PriceRange): RangeForm =>
	({ rangeType: "full_range", priceRange, deposit: EMPTY_DEPOSIT })

/** Creates the form with a suggestion for a custom range around the current price. */
export const openRangeForm = (marketPrice: number): RangeForm =>
	createRangeForm(getDefaultRange(marketPrice))

const rangeFormSlice = createSlice({
	name: "rangeForm",
	initialState: createRangeForm(EMPTY_PRICE_RANGE),
	reducers: {
		/** Chooses between the full range and a custom one. */
		rangeTypeChosen: (form, { payload }: PayloadAction<RangeType>) =>
		{
			form.rangeType = payload
		},

		/** Stores the typed limit of a custom range. */
		priceTyped: (form, { payload }: PayloadAction<{ bound: PriceBound, text: string }>) =>
		{
			form.priceRange = typePrice(form.priceRange, payload.bound, payload.text)
		},

		/** Corrects a typed range that cannot be used. */
		rangeSettled: (form, { payload }: PayloadAction<number>) =>
		{
			form.priceRange = settleRange(form.priceRange, payload)
		},

		/** Moves a limit of the range by a small step. */
		priceStepped: (form, { payload }: PayloadAction<{ bound: PriceBound, direction: 1 | -1, marketPrice: number }>) =>
		{
			form.priceRange = stepPrice(settleRange(form.priceRange, payload.marketPrice), payload.bound, payload.direction, payload.marketPrice)
		},

		/** Moves a limit of the range to the price under the pointer. */
		priceDragged: (form, { payload }: PayloadAction<{ bound: PriceBound, price: number, marketPrice: number }>) =>
		{
			form.priceRange = movePrice(settleRange(form.priceRange, payload.marketPrice), payload.bound, payload.price, payload.marketPrice)
		},

		/** Stores the typed amount of one token. */
		amountTyped: (form, { payload }: PayloadAction<{ side: PairSide, text: string }>) =>
		{
			form.deposit = createDepositForm(payload.side, payload.text)
		},
	},
})

export const { amountTyped, priceDragged, priceStepped, priceTyped, rangeSettled, rangeTypeChosen } = rangeFormSlice.actions
export const rangeFormReducer = rangeFormSlice.reducer

/** Returns the price of the first token of a pair in the second one. */
export const getMarketPrice = (pair: TokenPair, sqrtRatioX96: bigint): number =>
	sqrtRatioToPrice(sqrtRatioX96, getPairDecimals(pair))

/** Returns the range into which the form deposits at a given price. */
export const getFormTarget = (form: RangeForm, pair: TokenPair, fee: number, sqrtRatioX96: bigint): DepositTarget =>
{
	const tickSpacing = getTickSpacing(fee)
	const priceRange = settleRange(form.priceRange, getMarketPrice(pair, sqrtRatioX96))
	const range = form.rangeType === "full_range" ? getFullRange(tickSpacing) : getRangeTicks(priceRange, getPairDecimals(pair), tickSpacing)

	return createDepositTarget(pair, fee, range, sqrtRatioX96)
}
