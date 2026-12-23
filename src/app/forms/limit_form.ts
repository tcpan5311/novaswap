import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"
import { createOrderRequest } from "../blockchain/limit_orders"
import type { OrderRequest } from "../blockchain/limit_orders"
import { isSameToken } from "../blockchain/models"
import type { Route, Token } from "../blockchain/models"
import type { SwapSide } from "../blockchain/swaps"
import { PRICE_DECIMALS } from "../math/price_math"
import { formatAmount, formatPrice, invertPrice, parseAmount } from "../utils/formatting"
import { chooseToken } from "../utils/tokens"

export type Lifetime = "day" | "week" | "month" | "year"

export interface LimitForm {
	sellToken: Token | null
	buyToken: Token | null
	shownToken: Token | null
	pricedToken: Token | null
	side: SwapSide
	text: string
	priceText: string
	margin: number | null
	lifetime: Lifetime
}

export interface LimitAmounts {
	amountIn: bigint
	amountOut: bigint
}

const DAY = 86_400
const FULL_PERCENT = 100
const MARKET_TOLERANCE = 1e-6
const LIFETIMES: Record<Lifetime, number> = { day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY }

/** Creates the empty form of a limit order, which starts at the market price and is valid for a week. */
const createLimitForm = (): LimitForm =>
	({
		sellToken: null,
		buyToken: null,
		shownToken: null,
		pricedToken: null,
		side: "sell",
		text: "",
		priceText: "",
		margin: 0,
		lifetime: "week",
	})

/** Creates the two amounts of a limit order. */
const createLimitAmounts = (amountIn: bigint, amountOut: bigint): LimitAmounts =>
	({ amountIn, amountOut })

/** Returns the token whose price the form shows at first, which is the sold one unless that is the dollar. */
const chooseShownToken = (sellToken: Token | null, buyToken: Token | null, dollar: Token | null): Token | null =>
{
	if (sellToken === null || buyToken === null) return null

	return dollar !== null && isSameToken(sellToken, dollar) ? buyToken : sellToken
}

/** Tells whether two slots of the form hold the same token. */
const holdSameToken = (token: Token | null, other: Token | null): boolean =>
	token !== null && other !== null && isSameToken(token, other)

const limitFormSlice = createSlice({
	name: "limitForm",
	initialState: createLimitForm(),
	reducers: {
		/** Puts a token on one side of the order and returns to the market price of the new pair. */
		tokenChosen: (form, { payload }: PayloadAction<{ side: SwapSide, token: Token, dollar: Token | null }>) =>
		{
			const isSelling = payload.side === "sell"
			const { chosen, other } = chooseToken(payload.token, isSelling ? form.sellToken : form.buyToken, isSelling ? form.buyToken : form.sellToken)
			form.sellToken = isSelling ? chosen : other
			form.buyToken = isSelling ? other : chosen
			form.shownToken = chooseShownToken(form.sellToken, form.buyToken, payload.dollar)
			form.pricedToken = form.shownToken
			form.priceText = ""
			form.margin = 0
		},

		/** Stores a typed amount, from which the amount of the other side follows. */
		amountTyped: (form, { payload }: PayloadAction<{ side: SwapSide, text: string }>) =>
		{
			form.side = payload.side
			form.text = payload.text
		},

		/** Stores a typed price. */
		priceTyped: (form, { payload }: PayloadAction<string>) =>
		{
			form.pricedToken = form.shownToken
			form.priceText = payload
			form.margin = null
		},

		/** Sets the price to the market price improved by a percentage in favour of the user. */
		marginChosen: (form, { payload }: PayloadAction<number>) =>
		{
			form.pricedToken = form.shownToken
			form.priceText = ""
			form.margin = payload
		},

		/** Shows the price of the other token instead, while the order keeps the price as it was set. */
		priceInverted: (form) =>
		{
			form.shownToken = holdSameToken(form.shownToken, form.sellToken) ? form.buyToken : form.sellToken
		},

		/** Exchanges both tokens, where the typed amount stays with its token and the price stays as it is. */
		tokensSwitched: (form) =>
			form.sellToken === null || form.buyToken === null
				? form
				: { ...form, sellToken: form.buyToken, buyToken: form.sellToken, side: form.side === "sell" ? "buy" : "sell" },

		/** Chooses how long the order waits for its price. */
		lifetimeChosen: (form, { payload }: PayloadAction<Lifetime>) =>
		{
			form.lifetime = payload
		},

		/** Empties the amounts after an order has been placed. */
		amountsCleared: (form) =>
		{
			form.text = ""
		},
	},
})

export const {
	amountTyped,
	amountsCleared,
	lifetimeChosen,
	marginChosen,
	priceInverted,
	priceTyped,
	tokenChosen,
	tokensSwitched,
} = limitFormSlice.actions
export const limitFormReducer = limitFormSlice.reducer
export const EMPTY_LIMIT_FORM = createLimitForm()

/** Returns the token in which the form shows the price, or null as long as the pair is incomplete. */
export const getPriceUnit = ({ buyToken, sellToken, shownToken }: LimitForm): Token | null =>
	holdSameToken(shownToken, sellToken) ? buyToken : sellToken

/** Returns the direction in which the price of a token moves in favour of the user, which is down when the user buys it. */
export const getMarginSign = ({ buyToken }: LimitForm, token: Token | null): 1 | -1 =>
	holdSameToken(token, buyToken) ? -1 : 1

/** Turns the market price of the shown token into the one of the token whose price the user has set. */
const getPricedMarketPrice = ({ pricedToken, shownToken }: LimitForm, marketPrice: number): number =>
	holdSameToken(pricedToken, shownToken) ? marketPrice : 1 / marketPrice

/** Returns the price that the order asks for, which is the typed one or follows the market at the chosen distance. */
const getOrderPrice = (form: LimitForm, marketPrice: number | null): string =>
{
	if (form.margin === null) return form.priceText
	if (marketPrice === null) return ""

	return formatPrice(getPricedMarketPrice(form, marketPrice) * (1 + getMarginSign(form, form.pricedToken) * form.margin / FULL_PERCENT))
}

/** Returns the text of the shown price, which is turned around when the user has set the price of the other token. */
export const getLimitPriceText = (form: LimitForm, marketPrice: number | null): string =>
{
	const price = getOrderPrice(form, marketPrice)

	return holdSameToken(form.pricedToken, form.shownToken) || !(Number(price) > 0) ? price : invertPrice(price)
}

/** Converts an amount of one token of the pair into the other one at an exact price. */
const convertAtPrice = (amount: bigint, from: Token, to: Token, price: bigint, isFromPriced: boolean): bigint =>
{
	const fromUnit = 10n ** BigInt(from.decimals)
	const toUnit = 10n ** BigInt(to.decimals)
	const priceUnit = 10n ** BigInt(PRICE_DECIMALS)

	return isFromPriced ? amount * price * toUnit / (priceUnit * fromUnit) : amount * priceUnit * toUnit / (price * fromUnit)
}

/** Returns both amounts of an order, where one is typed and the other one follows from the price. */
export const getLimitAmounts = (form: LimitForm, marketPrice: number | null): LimitAmounts =>
{
	const { buyToken, pricedToken, sellToken, side, text } = form
	const price = parseAmount(getOrderPrice(form, marketPrice), PRICE_DECIMALS)
	const isPricedTokenSold = holdSameToken(pricedToken, sellToken)
	if (sellToken === null || buyToken === null || price === 0n) return createLimitAmounts(0n, 0n)

	if (side === "sell") {
		const amountIn = parseAmount(text, sellToken.decimals)

		return createLimitAmounts(amountIn, convertAtPrice(amountIn, sellToken, buyToken, price, isPricedTokenSold))
	}
	const amountOut = parseAmount(text, buyToken.decimals)

	return createLimitAmounts(convertAtPrice(amountOut, buyToken, sellToken, price, !isPricedTokenSold), amountOut)
}

/** Returns the text on one side of an order, which is the typed amount or the one that belongs to it. */
export const getLimitText = (form: LimitForm, side: SwapSide, { amountIn, amountOut }: LimitAmounts): string =>
{
	if (side === form.side) return form.text

	const token = side === "sell" ? form.sellToken : form.buyToken
	const amount = side === "sell" ? amountIn : amountOut

	return token === null || amount === 0n ? "" : formatAmount(amount, token.decimals)
}

/** Returns the order that a form describes, or null as long as it is incomplete. */
export const getOrderRequest = ({ buyToken, lifetime, sellToken }: LimitForm, { amountIn, amountOut }: LimitAmounts): OrderRequest | null =>
	sellToken === null || buyToken === null || amountIn === 0n || amountOut === 0n
		? null
		: createOrderRequest(sellToken, buyToken, amountIn, amountOut, LIFETIMES[lifetime])

/** Tells whether the market already offers a better price than the typed one. */
const isWorseThanMarket = (form: LimitForm, marketPrice: number): boolean =>
{
	const gain = Number(form.priceText) / getPricedMarketPrice(form, marketPrice) - 1

	return form.margin === null && getMarginSign(form, form.pricedToken) * gain < -MARKET_TOLERANCE
}

/** Returns the reason why an order cannot be placed, or an empty text when nothing is in its way. */
export const getLimitObstacle = (
	form: LimitForm,
	request: OrderRequest | null,
	routes: Route[] | null,
	marketPrice: number | null,
	available: bigint,
): string =>
{
	if (routes !== null && routes.length === 0) return "Pool not found"
	if (request === null || marketPrice === null) return "Incomplete fields"
	if (isWorseThanMarket(form, marketPrice)) return getMarginSign(form, form.shownToken) === 1 ? "Price below the market" : "Price above the market"

	return request.amountIn > available ? "Insufficient tokens" : ""
}
