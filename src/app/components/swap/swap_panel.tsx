import { useMemo, useReducer, useState } from "react"
import type { ReactNode } from "react"
import type { SwapSide } from "../../blockchain/swaps"
import {
	EMPTY_SWAP_FORM,
	amountTyped,
	getSwapObstacle,
	getSwapRequest,
	getSwapText,
	swapFormReducer,
	tokenChosen,
	tokensSwitched,
} from "../../forms/swap_form"
import { useMarketPools } from "../../hooks/use_market_pools"
import { useQuote } from "../../hooks/use_quote"
import { useRoutes } from "../../hooks/use_routes"
import { selectBalances, selectSettings } from "../../redux/blockchain_selectors"
import { swapTokens } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { writeAmount } from "../../utils/formatting"
import { getBalance, getChosenPair } from "../../utils/tokens"
import { getAppliedSlippage } from "../../utils/trade_settings"
import { ActionButton } from "../shared/action_button"
import { TokenDialog } from "../shared/token_dialog"
import { QuoteDetails } from "./quote_details"
import { SwapField } from "./swap_field"
import { SwitchButton } from "./switch_button"

/** Shows the form for swapping two tokens. */
export const SwapPanel = (): ReactNode =>
{
	const dispatch = useAppDispatch()
	const balances = useAppSelector(selectBalances)
	const settings = useAppSelector(selectSettings)
	const [form, update] = useReducer(swapFormReducer, EMPTY_SWAP_FORM)
	const [openSide, setOpenSide] = useState<SwapSide | null>(null)

	const { sellToken, buyToken } = form
	const pair = useMemo(() => getChosenPair(sellToken, buyToken), [buyToken, sellToken])
	const request = useMemo(() => getSwapRequest(form), [form])
	const pools = useMarketPools(pair)
	const routes = useRoutes(sellToken, buyToken, pools)
	const { quote, isCurrent } = useQuote(request, pools)

	const balance = getBalance(balances, sellToken)
	const obstacle = getSwapObstacle(request, routes, quote, balance)
	const slippage = quote === null ? 0 : getAppliedSlippage(settings, quote.automaticSlippage)

	return (
		<>
			<SwapField
				text={getSwapText(form, "sell", quote)}
				title="Sell"
				token={sellToken}
				onMax={() => sellToken && update(amountTyped({ side: "sell", text: writeAmount(balance, sellToken.decimals) }))}
				onOpen={() => setOpenSide("sell")}
				onType={(text) => update(amountTyped({ side: "sell", text }))}
			/>
			<SwitchButton onClick={() => update(tokensSwitched())} />
			<SwapField
				text={getSwapText(form, "buy", quote)}
				title="Buy"
				token={buyToken}
				onMax={null}
				onOpen={() => setOpenSide("buy")}
				onType={(text) => update(amountTyped({ side: "buy", text }))}
			/>
			{request !== null && quote !== null && (
				<QuoteDetails isAutomatic={settings.slippagePercent === null} quote={quote} request={request} slippage={slippage} />
			)}
			<ActionButton
				className={quote === null ? "mt-[10%]" : "mt-5"}
				isEnabled={isCurrent && obstacle === ""}
				label={isCurrent && obstacle !== "" ? obstacle : "Swap"}
				onClick={() => request && quote && dispatch(swapTokens({ request, quote, slippage }))}
			/>
			<TokenDialog
				isOpen={openSide !== null}
				onChoose={(token) =>
				{
					if (openSide !== null) update(tokenChosen({ side: openSide, token }))
					setOpenSide(null)
				}}
				onClose={() => setOpenSide(null)}
			/>
		</>
	)
}
