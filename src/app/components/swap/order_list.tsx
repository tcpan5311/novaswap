import { Button } from "primereact/button"
import { Card } from "primereact/card"
import { Tag } from "primereact/tag"
import type { TagProps } from "primereact/tag"
import type { ReactNode } from "react"
import type { LimitOrder, OrderStatus } from "../../blockchain/limit_orders"
import { selectBalances, selectOrders } from "../../redux/blockchain_selectors"
import { cancelLimitOrder } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { formatTokenAmount } from "../../utils/formatting"
import { getBalance } from "../../utils/tokens"

const CARD_STYLE = { root: { className: "mt-5 mb-10 rounded bg-white p-4 shadow-xl sm:p-8" } }
const SEVERITIES: Record<OrderStatus, TagProps["severity"]> = { open: "info", filled: "success", cancelled: "secondary", expired: "secondary" }

/** Returns the sentence that belongs to the status of an order. */
const describeStatus = ({ amountOut, buyToken, expiry, status }: LimitOrder): string =>
{
	const date = new Date(expiry * 1000).toLocaleString()
	if (status === "filled") return `Received ${formatTokenAmount(amountOut, buyToken)}`
	if (status === "cancelled") return "You have taken this order back"

	return status === "expired" ? `Expired ${date}` : `Expires ${date}`
}

/** Shows one limit order with a button that takes it back as long as it waits for its price. */
const OrderItem = ({ order }: { order: LimitOrder }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const balances = useAppSelector(selectBalances)
	const { amountIn, buyToken, id, minAmountOut, sellToken, status } = order
	const isOpen = status === "open"

	return (
		<li className="flex items-center justify-between gap-4 py-3">
			<div className="min-w-0 text-sm">
				<p className="font-semibold break-words">{formatTokenAmount(amountIn, sellToken)} → {formatTokenAmount(minAmountOut, buyToken)}</p>
				<p className="mt-0.5 text-xs text-gray-600">{describeStatus(order)}</p>
				{isOpen && getBalance(balances, sellToken) < amountIn && (
					<p className="mt-0.5 text-xs text-negative">Your wallet does not hold enough {sellToken.symbol} for this order</p>
				)}
			</div>
			<div className="flex shrink-0 items-center gap-2.5">
				<Tag severity={SEVERITIES[status]} value={status} />
				{isOpen && <Button outlined label="Cancel" onClick={() => dispatch(cancelLimitOrder(id))} />}
			</div>
		</li>
	)
}

/** Shows all limit orders of the user, the latest one first. */
export const OrderList = (): ReactNode =>
{
	const orders = useAppSelector(selectOrders)
	if (orders.length === 0) return null

	return (
		<Card pt={CARD_STYLE}>
			<h2 className="text-lg font-semibold text-purple-800">Your limit orders</h2>
			<ul className="mt-1 max-h-[360px] divide-y divide-gray-300 overflow-y-auto">
				{orders.map((order) => <OrderItem key={order.id} order={order} />)}
			</ul>
		</Card>
	)
}
