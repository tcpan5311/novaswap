import jwt from "jsonwebtoken"

const ALGORITHM = "HS256"

/** Returns the secret that signs position links. */
const getSecret = (): string =>
{
	const secret = process.env.JWT_SECRET
	if (!secret) throw new Error("JWT_SECRET is missing. Copy .env.example to .env.local and set it.")

	return secret
}

/** Signs the number of a position together with the amounts that it holds. */
export const signPosition = (tokenId: string, amount0: string, amount1: string): string =>
	jwt.sign({ tokenId, token0Amount0: amount0, token1Amount1: amount1 }, getSecret(), { algorithm: ALGORITHM })

/** Returns the number of the position in a signed link, or an empty text when the position held nothing. */
export const verifyPosition = (token: string): string =>
{
	const content = jwt.verify(token, getSecret(), { algorithms: [ALGORITHM] })
	if (typeof content === "string") return ""

	const isEmpty = Number(content.token0Amount0) === 0 && Number(content.token1Amount1) === 0

	return isEmpty ? "" : String(content.tokenId)
}
