import assert from "node:assert/strict"
import { describe, it } from "node:test"
import jwt from "jsonwebtoken"

process.env.JWT_SECRET = "a secret for this test only"

const { signPosition, verifyPosition } = await import("../../src/app/server/position_token")

describe("links to positions", () =>
{
	it("lead to the position that was signed", () =>
	{
		assert.equal(verifyPosition(signPosition("7", "1.5", "0")), "7")
	})

	it("lead nowhere when the position held nothing", () =>
	{
		assert.equal(verifyPosition(signPosition("7", "0", "0.0")), "")
	})

	it("are refused when they were forged", () =>
	{
		const [, content] = signPosition("7", "1", "1").split(".")
		const unsigned = jwt.sign({ tokenId: "7", token0Amount0: "1", token1Amount1: "1" }, "", { algorithm: "none" })

		assert.throws(() => verifyPosition(jwt.sign({ tokenId: "7" }, "another secret")), jwt.JsonWebTokenError)
		assert.throws(() => verifyPosition(unsigned), jwt.JsonWebTokenError)
		assert.throws(() => verifyPosition(`${unsigned.split(".")[0]}.${content}.`), jwt.JsonWebTokenError)
	})
})
