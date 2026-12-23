import { JsonWebTokenError } from "jsonwebtoken"
import { NextResponse } from "next/server"
import { signPosition, verifyPosition } from "../../server/position_token"

/** Creates an answer that reports a failure. */
const createFailure = (error: string, status: number): NextResponse =>
	NextResponse.json({ error }, { status })

/** Reads the fields of a request as text, where missing ones are empty. */
const readFields = async (request: Request): Promise<Record<string, string>> =>
{
	const body: unknown = await request.json()
	const entries = typeof body === "object" && body !== null ? Object.entries(body) : []

	return Object.fromEntries(entries.map(([name, value]) => [name, String(value)]))
}

/** Signs a position or reads a signed one, depending on the requested action. */
const answer = async (request: Request): Promise<NextResponse> =>
{
	const { action, tokenId, token, token0Amount0, token1Amount1 } = await readFields(request)
	if (action === "sign") {
		return tokenId ? NextResponse.json({ token: signPosition(tokenId, token0Amount0 || "0", token1Amount1 || "0") }) : createFailure("Missing tokenId for signing", 400)
	}
	if (action !== "verify") return createFailure("Invalid action", 400)
	if (!token) return createFailure("Missing token for verification", 400)

	const verifiedId = verifyPosition(token)

	return NextResponse.json(verifiedId === "" ? { message: "Invalid or expired token" } : { tokenId: verifiedId })
}

/** Handles requests to sign and to verify position links. */
export const POST = async (request: Request): Promise<NextResponse> =>
{
	try {
		return await answer(request)
	} catch (error) {
		if (error instanceof JsonWebTokenError) return createFailure("Invalid or expired token", 401)
		if (error instanceof SyntaxError) return createFailure("Invalid request", 400)

		return createFailure(error instanceof Error ? error.message : "The request failed", 500)
	}
}
