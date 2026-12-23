import type { ContractTransaction } from "ethers"
import { addSlippage, subtractSlippage } from "../math/liquidity_math"
import { getManagerContract } from "./contracts"
import type { ContractOf, ManagerMethods } from "./contracts"
import type { Quote, SwapPart, Token } from "./models"
import { createSpending } from "./permits"
import { encodeRoute } from "./routes"
import type { Session } from "./session"
import { runCalls } from "./transactions"

export type SwapSide = "sell" | "buy"

export interface SwapRequest {
	sellToken: Token
	buyToken: Token
	side: SwapSide
	amount: bigint
}

/** Creates a request to sell or to buy an exact amount. */
export const createSwapRequest = (sellToken: Token, buyToken: Token, side: SwapSide, amount: bigint): SwapRequest =>
	({ sellToken, buyToken, side, amount })

/** Returns the least that a part of a swap has to yield, or the most that it may cost, after the slippage that the trader accepts. */
const getPartLimit = ({ amountIn, amountOut }: SwapPart, side: SwapSide, slippage: number): bigint =>
	side === "sell" ? subtractSlippage(amountOut, slippage) : addSlippage(amountIn, slippage)

/** Returns the least that a trader receives for a sale, or the most that a purchase costs, after the slippage that the trader accepts. */
export const getSwapLimit = (quote: Quote, side: SwapSide, slippage: number): bigint =>
	quote.parts.reduce((total, part) => total + getPartLimit(part, side, slippage), 0n)

/** Writes the call that runs one part of a swap within its limit. */
const createSwapCall = async (
	part: SwapPart,
	side: SwapSide,
	recipient: string,
	slippage: number,
	manager: ContractOf<ManagerMethods>,
): Promise<ContractTransaction> =>
{
	const path = encodeRoute(part.route)
	const limit = getPartLimit(part, side, slippage)

	return side === "sell"
		? manager.swapExactInput.populateTransaction({ path, recipient, amountIn: part.amountIn, minAmountOut: limit })
		: manager.swapExactOutput.populateTransaction({ path, recipient, amountOut: part.amountOut, maxAmountIn: limit })
}

/** Runs all parts of a swap in one transaction, within the slippage that the trader accepts. */
export const executeSwap = async (session: Session, request: SwapRequest, quote: Quote, slippage: number): Promise<void> =>
{
	const cost = request.side === "sell" ? quote.amountIn : getSwapLimit(quote, request.side, slippage)
	const manager = getManagerContract(session.deployment.UniswapV3ManagerAddress, session.reader)
	const calls = await Promise.all(quote.parts.map((part) => createSwapCall(part, request.side, session.account, slippage, manager)))

	await runCalls(session, manager, calls, [createSpending(request.sellToken.address, cost)])
}
