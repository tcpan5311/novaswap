import type { UnknownAction } from "@reduxjs/toolkit"
import dynamic from "next/dynamic"
import { Card } from "primereact/card"
import { useEffect, useMemo, useReducer } from "react"
import type { Dispatch, ReactNode } from "react"
import { createDepositRequest } from "../../blockchain/liquidity"
import type { DepositRequest } from "../../blockchain/liquidity"
import { createPoolId } from "../../blockchain/models"
import type { TokenPair } from "../../blockchain/models"
import { getDeposit, getDepositObstacle, getDepositSlippage } from "../../forms/deposit_form"
import { settleRange } from "../../forms/price_range"
import type { PriceBound } from "../../forms/price_range"
import {
	amountTyped,
	getFormTarget,
	getMarketPrice,
	openRangeForm,
	priceDragged,
	priceStepped,
	priceTyped,
	rangeFormReducer,
	rangeSettled,
	rangeTypeChosen,
} from "../../forms/range_form"
import type { RangeType } from "../../forms/range_form"
import { selectBalances, selectHistory, selectSettings } from "../../redux/blockchain_selectors"
import { refreshPriceHistory } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { formatPrice } from "../../utils/formatting"
import { getTokenLabel } from "../../utils/tokens"
import { ActionButton } from "../shared/action_button"
import { DepositFields } from "../shared/deposit_fields"
import { PillTabs } from "../shared/pill_tabs"
import type { PillOption } from "../shared/pill_tabs"
import { PoolName } from "../shared/pool_name"
import { SectionHeading } from "../shared/section_heading"
import { PriceLimit } from "./price_limit"
import type { PriceEditor } from "./price_limit"

const HISTORY_PERIOD = 600
const RANGE_TYPES: PillOption<RangeType>[] = [
	{ label: "Full range", value: "full_range" },
	{ label: "Custom range", value: "custom_range" },
]

interface RangeStepProps {
	pair: TokenPair
	fee: number
	sqrtRatioX96: bigint
	isNewPool: boolean
	action: string
	onDeposit: (request: DepositRequest) => void
}

/** Keeps the space of the chart free until it has been loaded. */
const ChartSpace = (): ReactNode =>
	<div className="h-[300px]" />

/** Loads the chart only when a user gets to it, because it is the largest part of the page. */
const RangeChart = dynamic(async () => (await import("./range_chart")).RangeChart, { loading: ChartSpace, ssr: false })

/** Creates the actions that change one limit of a custom range. */
const createPriceEditor = (bound: PriceBound, marketPrice: number, update: Dispatch<UnknownAction>): PriceEditor =>
	({
		onType: (text) =>
			update(priceTyped({ bound, text })),
		onLeave: () =>
			update(rangeSettled(marketPrice)),
		onStep: (direction) =>
			update(priceStepped({ bound, direction, marketPrice })),
	})

/** Shows the second step, in which the user sets the price range and the deposit. */
export const RangeStep = ({ pair, fee, sqrtRatioX96, isNewPool, action, onDeposit }: RangeStepProps): ReactNode =>
{
	const dispatch = useAppDispatch()
	const marketPrice = getMarketPrice(pair, sqrtRatioX96)
	const [form, update] = useReducer(rangeFormReducer, marketPrice, openRangeForm)
	const balances = useAppSelector(selectBalances)
	const settings = useAppSelector(selectSettings)
	const id = useMemo(() => createPoolId(pair, fee), [fee, pair])
	const points = useAppSelector((state) => selectHistory(state, id, HISTORY_PERIOD))

	useEffect(() =>
	{
		if (!isNewPool) dispatch(refreshPriceHistory({ id, pair, period: HISTORY_PERIOD }))
	}, [dispatch, id, isNewPool, pair])

	const isFullRange = form.rangeType === "full_range"
	const target = useMemo(() => getFormTarget(form, pair, fee, sqrtRatioX96), [fee, form, pair, sqrtRatioX96])
	const deposit = useMemo(() => getDeposit(form.deposit, target), [form.deposit, target])
	const obstacle = getDepositObstacle(target, deposit, balances)
	const unit = `${getTokenLabel(pair.token1)} per ${getTokenLabel(pair.token0)}`

	return (
		<>
			<Card>
				<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
					<PoolName fee={fee} pair={pair} />
					<p className="text-sm text-gray-700">1 {pair.token0.symbol} = {formatPrice(marketPrice)} {pair.token1.symbol}</p>
				</div>
			</Card>
			<Card className="mt-4">
				<h2 className="mb-5 text-lg font-semibold text-purple-800">Set price range</h2>
				<PillTabs
					className=""
					label="Price range"
					options={RANGE_TYPES}
					value={form.rangeType}
					onChoose={(rangeType) => update(rangeTypeChosen(rangeType))}
				/>
				{isNewPool
					? <p className="mt-4 text-sm text-gray-700">This pool is new, so there is no price history to show yet.</p>
					: (
						<RangeChart
							points={points}
							range={isFullRange ? null : settleRange(form.priceRange, marketPrice)}
							onDrag={(bound, price) => update(priceDragged({ bound, price, marketPrice }))}
						/>
					)}
				<div className="mt-[15px] grid gap-4 lg:grid-cols-2">
					<PriceLimit
						editor={isFullRange ? null : createPriceEditor("min", marketPrice, update)}
						price={isFullRange ? "0" : form.priceRange.min}
						title="Min price"
						unit={unit}
					/>
					<PriceLimit
						editor={isFullRange ? null : createPriceEditor("max", marketPrice, update)}
						price={isFullRange ? "∞" : form.priceRange.max}
						title="Max price"
						unit={unit}
					/>
				</div>
				<SectionHeading className="mt-[30px]" hint="Specify the token amounts for your liquidity contribution." title="Deposit tokens" />
				<DepositFields
					deposit={deposit}
					form={form.deposit}
					getLabel={getTokenLabel}
					target={target}
					onType={(side, text) => update(amountTyped({ side, text }))}
				/>
				<ActionButton
					className="mt-[5%]"
					isEnabled={obstacle === ""}
					label={obstacle === "" ? action : obstacle}
					onClick={() => onDeposit(createDepositRequest(pair, fee, target.range, deposit, sqrtRatioX96, getDepositSlippage(settings, target)))}
				/>
			</Card>
		</>
	)
}
