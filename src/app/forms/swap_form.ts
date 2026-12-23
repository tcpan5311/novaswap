import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import type { Quote, Route, Token } from "../blockchain/models"
import { createSwapRequest } from "../blockchain/swaps"
import type { SwapRequest, SwapSide } from "../blockchain/swaps"
import { PRICE_DECIMALS } from "../math/price_math"
import { formatAmount, parseAmount } from "../utils/formatting"
import { chooseToken } from "../utils/tokens"

export interface SwapForm {
	sellToken: Token | null
	buyToken: Token | null
	side: SwapSide
	text: string
}

/** Creates the empty form of a swap. */
const createSwapForm = (): SwapForm =>
	({ sellToken: null, buyToken: null, side: "sell", text: "" })

const swapFormSlice = createSlice({
	name: "swapForm",
	initialState: createSwapForm(),
	reducers: {
		/** Puts a token on one side of the swap. */
		tokenChosen: (form, { payload }: PayloadAction<{ side: SwapSide, token: Token }>) =>
		{
			const isSelling = payload.side === "sell"
			const { chosen, other } = chooseToken(payload.token, isSelling ? form.sellToken : form.buyToken, isSelling ? form.buyToken : form.sellToken)
			form.sellToken = isSelling ? chosen : other
			form.buyToken = isSelling ? other : chosen
		},

		/** Stores a typed amount, to which the quote adds the amount of the other side. */
		amountTyped: (form, { payload }: PayloadAction<{ side: SwapSide, text: string }>) =>
		{
			form.side = payload.side
			form.text = payload.text
		},

		/** Exchanges both tokens, where the typed amount stays with its token. */
		tokensSwitched: (form) =>
			form.sellToken === null || form.buyToken === null
				? form
				: { sellToken: form.buyToken, buyToken: form.sellToken, side: form.side === "sell" ? "buy" : "sell", text: form.text },
	},
})

export const { amountTyped, tokenChosen, tokensSwitched } = swapFormSlice.actions
export const swapFormReducer = swapFormSlice.reducer
export const EMPTY_SWAP_FORM = createSwapForm()

/** Returns the request that a form describes, or null as long as it is incomplete. */
export const getSwapRequest = ({ sellToken, buyToken, side, text }: SwapForm): SwapRequest | null =>
{
	if (sellToken === null || buyToken === null) return null

	const amount = parseAmount(text, side === "sell" ? sellToken.decimals : buyToken.decimals)

	return amount === 0n ? null : createSwapRequest(sellToken, buyToken, side, amount)
}

/** Returns how many decimals the amount of a token can have. */
export const getMaxDecimals = (token: Token | null): number =>
	token === null ? PRICE_DECIMALS : token.decimals

/** Returns the text on one side of a swap, which is the typed amount or the one that the quote answers with. */
export const getSwapText = (form: SwapForm, side: SwapSide, quote: Quote | null): string =>
{
	if (side === form.side) return form.text
	const token = side === "sell" ? form.sellToken : form.buyToken
	if (quote === null || token === null) return ""

	return formatAmount(side === "sell" ? quote.amountIn : quote.amountOut, token.decimals)
}

/** Returns the reason why a swap cannot start, or an empty text when nothing is in its way. */
export const getSwapObstacle = (request: SwapRequest | null, routes: Route[] | null, quote: Quote | null, balance: bigint): string =>
{
	if (routes !== null && routes.length === 0) return "Pool not found"
	if (request === null) return "Incomplete fields"

	const amountIn = quote === null ? 0n : quote.amountIn
	if (balance < (request.side === "sell" ? request.amount : amountIn)) return "Insufficient tokens"

	return quote === null ? "Insufficient liquidity" : ""
}
