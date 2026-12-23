import { convertAmount, convertPairAmounts, getTokenPrice } from "../blockchain/market_prices"
import { isSameToken } from "../blockchain/models"
import type { Pool, Position, Token } from "../blockchain/models"
import { getBalance } from "./tokens"

const FULL_PERCENT = 100

export interface Holding {
	token: Token
	balance: bigint
	price: number | null
	value: number | null
}

export interface PositionWorth {
	position: Position
	value: number | null
	earnings: number | null
}

export interface Exposure {
	token: Token
	value: number
	percent: number
}

export interface Portfolio {
	holdings: Holding[]
	positions: PositionWorth[]
	tokenValue: number
	liquidityValue: number
	earnings: number
}

/** Creates what the user holds of a token, whose price and value are unknown when no pool trades the token. */
const createHolding = (token: Token, balance: bigint, price: number | null, value: number | null): Holding =>
	({ token, balance, price, value })

/** Creates what a position and its uncollected fees are worth, which is unknown when a price is missing. */
const createPositionWorth = (position: Position, value: number | null, earnings: number | null): PositionWorth =>
	({ position, value, earnings })

/** Creates what the user holds of a token everywhere together. */
const createExposure = (token: Token, value: number, percent: number): Exposure =>
	({ token, value, percent })

/** Adds up values, where unknown ones count as nothing. */
const sumValues = (values: (number | null)[]): number =>
	values.reduce<number>((total, value) => value === null ? total : total + value, 0)

/** Values everything that an account holds in dollars. */
export const createPortfolio = (tokens: Token[], balances: Record<string, bigint>, positions: Position[], dollar: Token, pools: Pool[]): Portfolio =>
{
	const holdings = tokens.map((token) =>
	{
		const balance = getBalance(balances, token)

		return createHolding(token, balance, getTokenPrice(token, dollar, tokens, pools), convertAmount(balance, token, dollar, tokens, pools))
	})
	const worths = positions.map((position) => createPositionWorth(
		position,
		convertPairAmounts(position.amounts, position.pair, dollar, tokens, pools),
		convertPairAmounts(position.fees, position.pair, dollar, tokens, pools),
	))

	return {
		holdings,
		positions: worths,
		tokenValue: sumValues(holdings.map(({ value }) => value)),
		liquidityValue: sumValues(worths.map(({ value }) => value)),
		earnings: sumValues(worths.map(({ earnings }) => earnings)),
	}
}

/** Returns what a portfolio is worth altogether. */
export const getTotalValue = ({ earnings, liquidityValue, tokenValue }: Portfolio): number =>
	tokenValue + liquidityValue + earnings

/** Returns how much of a token belongs to a position, including the fees that have not been collected. */
const getAmountInPosition = (token: Token, { amounts, fees, pair }: Position): bigint =>
{
	if (isSameToken(pair.token0, token)) return amounts.amount0 + fees.amount0

	return isSameToken(pair.token1, token) ? amounts.amount1 + fees.amount1 : 0n
}

/** Returns how a portfolio is spread over the tokens, counting what is in the wallet and in the pools, without tokens that are worth nothing. */
export const getExposures = (portfolio: Portfolio, dollar: Token, pools: Pool[]): Exposure[] =>
{
	const tokens = portfolio.holdings.map(({ token }) => token)
	const values = portfolio.holdings.map(({ balance, token }) =>
	{
		const amount = portfolio.positions.reduce((total, { position }) => total + getAmountInPosition(token, position), balance)

		return sumValues([convertAmount(amount, token, dollar, tokens, pools)])
	})
	const total = sumValues(values)

	return tokens
		.map((token, index) => createExposure(token, values[index], total === 0 ? 0 : values[index] / total * FULL_PERCENT))
		.filter(({ value }) => value > 0)
		.sort((exposure, other) => other.value - exposure.value)
}
