import { createTokenPair, isSameToken } from "../blockchain/models"
import type { Token, TokenPair } from "../blockchain/models"

const OTHER_TOKEN_COLOR = "#868e96"
const TOKEN_COLORS = new Map([["ETH", "#7c00f6"], ["USDC", "#0b84a5"], ["UNI", "#d6336c"]])

export interface TokenChoice {
	chosen: Token | null
	other: Token | null
}

/** Returns the name of a token followed by its symbol. */
export const getTokenLabel = (token: Token): string =>
	`${token.name} (${token.symbol})`

/** Returns the colour that stands for a token everywhere, which is grey for tokens without a colour of their own. */
export const getTokenColor = (symbol: string): string =>
{
	const color = TOKEN_COLORS.get(symbol)

	return color ? color : OTHER_TOKEN_COLOR
}

/** Returns the symbols of a pair in the order of its pools. */
export const getPairLabel = (pair: TokenPair): string =>
	`${pair.token0.symbol} / ${pair.token1.symbol}`

/** Returns how much of a token the user holds, which is nothing as long as the balance is unknown. */
export const getBalance = (balances: Record<string, bigint>, token: Token | null): bigint =>
	token !== null && token.address in balances ? balances[token.address] : 0n

/** Adds the tokens to a list that are not on it yet. */
export const mergeTokens = (tokens: Token[], others: Token[]): Token[] =>
	tokens.concat(others.filter((other) => !tokens.some((token) => isSameToken(token, other))))

/** Returns the pair of two tokens, or null as long as one of them is missing. */
export const getChosenPair = (tokenA: Token | null, tokenB: Token | null): TokenPair | null =>
	tokenA === null || tokenB === null ? null : createTokenPair(tokenA, tokenB)

/** Puts a token into a slot, clearing the other slot if it holds the same token and filling it with the earlier choice if it is free. */
export const chooseToken = (token: Token, chosen: Token | null, other: Token | null): TokenChoice =>
{
	if (chosen !== null && chosen.address === token.address) return { chosen, other }
	if (other !== null && other.address === token.address) return { chosen: token, other: null }

	return { chosen: token, other: other === null ? chosen : other }
}
