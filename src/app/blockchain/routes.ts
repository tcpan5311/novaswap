import { solidityPacked } from "ethers"
import { createPoolId, createRoute, createTokenPair, getPoolKey, isSameToken } from "./models"
import type { Pool, Route, Token } from "./models"

const MAX_POOLS_PER_ROUTE = 3

/** Returns the pools that trade two tokens for each other. */
export const findDirectPools = (tokenA: Token, tokenB: Token, pools: Pool[]): Pool[] =>
{
	const pair = createTokenPair(tokenA, tokenB)

	return pools.filter(({ id }) => getPoolKey(id) === getPoolKey(createPoolId(pair, id.fee)))
}

/** Returns every way to lead a route through one more pool to a token that it has not visited yet. */
const extendRoute = (route: Route, tokens: Token[], pools: Pool[]): Route[] =>
{
	const [lastToken] = route.tokens.slice(-1)

	return tokens
		.filter((token) => !route.tokens.some((visited) => isSameToken(visited, token)))
		.flatMap((token) => findDirectPools(lastToken, token, pools).map((pool) => createRoute([...route.tokens, token], [...route.pools, pool])))
}

/** Returns all routes that continue an unfinished one until it reaches the wanted token. */
const completeRoute = (route: Route, target: Token, tokens: Token[], pools: Pool[]): Route[] =>
{
	const [lastToken] = route.tokens.slice(-1)
	if (isSameToken(lastToken, target)) return [route]
	if (route.pools.length === MAX_POOLS_PER_ROUTE) return []

	return extendRoute(route, tokens, pools).flatMap((longerRoute) => completeRoute(longerRoute, target, tokens, pools))
}

/** Returns every route from one token to another through the given pools, starting with the shortest ones. */
export const findRoutes = (sellToken: Token, buyToken: Token, tokens: Token[], pools: Pool[]): Route[] =>
	completeRoute(createRoute([sellToken], []), buyToken, tokens, pools)
		.sort((route, other) => route.pools.length - other.pools.length)

/** Tells whether two routes lead through a common pool, where each of them would change the price for the other. */
export const haveCommonPool = (route: Route, other: Route): boolean =>
	route.pools.some((pool) => other.pools.some(({ address }) => address === pool.address))

/** Writes a route in the format that the contracts read. */
export const encodeRoute = ({ tokens, pools }: Route): string =>
{
	const [firstToken, ...laterTokens] = tokens.map(({ address }) => address)

	return solidityPacked(
		["address", ...pools.flatMap(() => ["uint24", "address"])],
		[firstToken, ...pools.flatMap(({ id }, index) => [id.fee, laterTokens[index]])],
	)
}
