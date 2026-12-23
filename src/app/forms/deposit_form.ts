import type { Token, TokenPair } from "../blockchain/models"
import { createTokenAmounts, getDepositAmounts, isTokenNeeded } from "../math/liquidity_math"
import type { PairSide, TokenAmounts } from "../math/liquidity_math"
import type { TickRange } from "../math/tick_math"
import { formatAmount, parseAmount } from "../utils/formatting"
import { getBalance } from "../utils/tokens"
import { AUTOMATIC_LIQUIDITY_SLIPPAGE, getAppliedSlippage } from "../utils/trade_settings"
import type { TradeSettings } from "../utils/trade_settings"

export interface DepositForm {
	side: PairSide
	text: string
}

export interface DepositTarget {
	pair: TokenPair
	fee: number
	range: TickRange
	sqrtRatioX96: bigint
}

/** Creates the entry of a deposit, where the user types one amount and the other one follows from it. */
export const createDepositForm = (side: PairSide, text: string): DepositForm =>
	({ side, text })

/** Creates the description of the range that receives a deposit and of the price at that moment. */
export const createDepositTarget = (pair: TokenPair, fee: number, range: TickRange, sqrtRatioX96: bigint): DepositTarget =>
	({ pair, fee, range, sqrtRatioX96 })

export const EMPTY_DEPOSIT = createDepositForm("token0", "")

/** Returns the token on one side of a deposit. */
export const getDepositToken = (target: DepositTarget, side: PairSide): Token =>
	target.pair[side]

/** Tells whether the range of a deposit takes the token on the given side. */
export const isSideNeeded = (target: DepositTarget, side: PairSide): boolean =>
	isTokenNeeded(target.sqrtRatioX96, target.range, side)

/** Returns both amounts of a deposit in the smallest units of their tokens. */
export const getDeposit = (form: DepositForm, target: DepositTarget): TokenAmounts =>
{
	const amount = parseAmount(form.text, getDepositToken(target, form.side).decimals)

	return amount === 0n
		? createTokenAmounts(0n, 0n)
		: getDepositAmounts(target.sqrtRatioX96, target.range, form.side, amount)
}

/** Returns the text on one side of a deposit, which is the typed amount or the one that belongs to it. */
export const getDepositText = (form: DepositForm, target: DepositTarget, deposit: TokenAmounts, side: PairSide): string =>
{
	if (side === form.side) return form.text
	const amount = side === "token0" ? deposit.amount0 : deposit.amount1

	return amount === 0n ? "" : formatAmount(amount, getDepositToken(target, side).decimals)
}

/** Returns the slippage of a deposit, which is none by default when the range takes a single token, because then the price does not change the amounts. */
export const getDepositSlippage = (settings: TradeSettings, target: DepositTarget): number =>
	getAppliedSlippage(settings, isSideNeeded(target, "token0") && isSideNeeded(target, "token1") ? AUTOMATIC_LIQUIDITY_SLIPPAGE : 0)

/** Returns the reason why a deposit cannot start, or an empty text when nothing is in its way. */
export const getDepositObstacle = (target: DepositTarget, { amount0, amount1 }: TokenAmounts, balances: Record<string, bigint>): string =>
{
	const isIncomplete = (isSideNeeded(target, "token0") && amount0 === 0n) || (isSideNeeded(target, "token1") && amount1 === 0n)
	if (isIncomplete) return "Incomplete fields"

	const isAffordable = amount0 <= getBalance(balances, target.pair.token0) && amount1 <= getBalance(balances, target.pair.token1)

	return isAffordable ? "" : "Insufficient tokens"
}
