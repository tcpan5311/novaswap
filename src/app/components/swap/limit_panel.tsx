import { useMemo, useReducer, useState } from "react"
import type { ReactNode } from "react"
import { getReservedAmount } from "../../blockchain/limit_orders"
import { getTokenPrice } from "../../blockchain/market_prices"
import type { SwapSide } from "../../blockchain/swaps"
import {
	EMPTY_LIMIT_FORM,
	amountTyped,
	amountsCleared,
	getLimitAmounts,
	getLimitObstacle,
	getLimitPriceText,
	getLimitText,
	getOrderRequest,
	getPriceUnit,
	lifetimeChosen,
	limitFormReducer,
	tokenChosen,
	tokensSwitched,
} from "../../forms/limit_form"
import type { Lifetime } from "../../forms/limit_form"
import { useMarketPools } from "../../hooks/use_market_pools"
import { useRoutes } from "../../hooks/use_routes"
import { selectBalances, selectDollar, selectIsFillerReady, selectOrders, selectTokens } from "../../redux/blockchain_selectors"
import { placeLimitOrder } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { writeAmount } from "../../utils/formatting"
import { getBalance, getChosenPair } from "../../utils/tokens"
import { ActionButton } from "../shared/action_button"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { TokenDialog } from "../shared/token_dialog"
import { LimitPrice } from "./limit_price"
import { SwapField } from "./swap_field"
import { SwitchButton } from "./switch_button"

const LIFETIMES: PillOption<Lifetime>[] = [
	{ label: "1 day", value: "day" },
	{ label: "1 week", value: "week" },
	{ label: "1 month", value: "month" },
	{ label: "1 year", value: "year" },
]

/** Shows the form for an order that waits until the market reaches its price. */
export const LimitPanel = (): ReactNode =>
{
	const dispatch = useAppDispatch()
	const balances = useAppSelector(selectBalances)
	const dollar = useAppSelector(selectDollar)
	const isFillerReady = useAppSelector(selectIsFillerReady)
	const orders = useAppSelector(selectOrders)
	const tokens = useAppSelector(selectTokens)
	const [form, update] = useReducer(limitFormReducer, EMPTY_LIMIT_FORM)
	const [openSide, setOpenSide] = useState<SwapSide | null>(null)

	const { sellToken, buyToken, shownToken } = form
	const pair = useMemo(() => getChosenPair(sellToken, buyToken), [buyToken, sellToken])
	const pools = useMarketPools(pair)
	const routes = useRoutes(sellToken, buyToken, pools)
	const unit = getPriceUnit(form)
	const marketPrice = useMemo(() =>
		pools === null || shownToken === null || unit === null ? null : getTokenPrice(shownToken, unit, tokens, pools), [pools, shownToken, tokens, unit])

	const amounts = getLimitAmounts(form, marketPrice)
	const request = getOrderRequest(form, amounts)
	const reserved = sellToken === null ? 0n : getReservedAmount(orders, sellToken)
	const balance = getBalance(balances, sellToken)
	const available = balance > reserved ? balance - reserved : 0n
	const obstacle = getLimitObstacle(form, request, routes, marketPrice, available)

	return (
		<>
			<LimitPrice form={form} marketPrice={marketPrice} text={getLimitPriceText(form, marketPrice)} update={update} />
			<div className="mt-[5%]">
				<SwapField
					text={getLimitText(form, "sell", amounts)}
					title="Sell"
					token={sellToken}
					onMax={() => sellToken && update(amountTyped({ side: "sell", text: writeAmount(available, sellToken.decimals) }))}
					onOpen={() => setOpenSide("sell")}
					onType={(text) => update(amountTyped({ side: "sell", text }))}
				/>
			</div>
			<SwitchButton onClick={() => update(tokensSwitched())} />
			<SwapField
				text={getLimitText(form, "buy", amounts)}
				title="Buy"
				token={buyToken}
				onMax={null}
				onOpen={() => setOpenSide("buy")}
				onType={(text) => update(amountTyped({ side: "buy", text }))}
			/>
			<p className="mt-[5%] mb-2.5 text-lg leading-[1.2]">Expiry</p>
			<PillTabs
				className=""
				label="Expiry"
				options={LIFETIMES}
				value={form.lifetime}
				onChoose={(lifetime) => update(lifetimeChosen(lifetime))}
			/>
			<ActionButton
				className="mt-[10%]"
				isEnabled={obstacle === ""}
				label={obstacle === "" ? "Place limit order" : obstacle}
				onClick={() =>
				{
					if (request !== null) dispatch(placeLimitOrder(request)).unwrap().then(() => update(amountsCleared())).catch(() => null)
				}}
			/>
			<p className="mt-2.5 text-xs text-gray-600">
				Your tokens stay in your wallet until the order is filled. That happens as soon as the pools pay the full amount after their fees, which can be
				a little later than the moment when the market reaches your price.
			</p>
			{!isFillerReady && (
				<p className="mt-2.5 text-xs text-negative">
					Nobody fills orders on this network yet. Set ORDER_FILLER_PRIVATE_KEY on the server, as the guide explains.
				</p>
			)}
			<TokenDialog
				isOpen={openSide !== null}
				onChoose={(token) =>
				{
					if (openSide !== null) update(tokenChosen({ side: openSide, token, dollar }))
					setOpenSide(null)
				}}
				onClose={() => setOpenSide(null)}
			/>
		</>
	)
}
