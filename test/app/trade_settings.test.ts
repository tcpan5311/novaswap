import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createToken, createTokenPair } from "../../src/app/blockchain/models"
import { createDepositTarget, getDepositSlippage } from "../../src/app/forms/deposit_form"
import { createTickRange, getSqrtRatioAtTick } from "../../src/app/math/tick_math"
import {
	DEFAULT_SETTINGS,
	createTradeSettings,
	getAppliedSlippage,
	getDeadlineHint,
	getSlippageHint,
	loadTradeSettings,
	readDeadline,
	readSlippage,
	saveTradeSettings,
} from "../../src/app/utils/trade_settings"

/** Returns how serious the hint about a typed slippage is, or an empty text when there is none. */
const getSeverity = (text: string): string =>
{
	const hint = getSlippageHint(text)

	return hint === null ? "" : hint.severity
}

describe("trade settings", () =>
{
	it("fall back to the automatic slippage when the typed one is empty or above 50 percent", () =>
	{
		assert.deepEqual(["", ".", "0", "0.5", "50", "50.01", "99"].map(readSlippage), [null, null, 0, 0.5, 50, null, null])
		assert.equal(getAppliedSlippage(DEFAULT_SETTINGS, 123), 123)
		assert.equal(getAppliedSlippage(createTradeSettings(0.55, 30), 123), 55)
		assert.equal(getAppliedSlippage(createTradeSettings(0, 30), 123), 0)
	})

	it("warn about a slippage outside of 0.05 to 1 percent and refuse one above 50", () =>
	{
		assert.deepEqual(["", "0.04", "0.05", "1", "1.01", "50", "51"].map(getSeverity), ["", "warning", "", "", "warning", "warning", "error"])
	})

	it("accept a deadline of one minute to three days", () =>
	{
		assert.deepEqual(["", "0", "1", "45", "4320", "4321"].map(readDeadline), [30, 30, 1, 45, 4320, 30])
		assert.deepEqual(["", "0", "1", "45", "4320", "4321"].map((text) => getDeadlineHint(text) === null), [true, false, true, true, true, false])
	})

	it("ask for no slippage by default when a deposit takes a single token", () =>
	{
		const [first, second] = [1, 2].map((number) => createToken(`0x000000000000000000000000000000000000000${number}`, "", "", 18))
		const [inRange, besideRange] = [90, 0].map((tick) =>
			createDepositTarget(createTokenPair(first, second), 3000, createTickRange(60, 120), getSqrtRatioAtTick(tick)))

		assert.equal(getDepositSlippage(DEFAULT_SETTINGS, inRange), 50)
		assert.equal(getDepositSlippage(DEFAULT_SETTINGS, besideRange), 0)
		assert.equal(getDepositSlippage(createTradeSettings(2, 30), besideRange), 200)
	})

	it("survive until the next visit, where damaged ones are replaced", () =>
	{
		const storage = new Map<string, string>()
		Reflect.set(globalThis, "window", {
			localStorage: {
				getItem: (key: string) =>
					storage.has(key) ? storage.get(key) : null,
				setItem: (key: string, value: string) =>
					storage.set(key, value),
			},
		})
		try {
			assert.deepEqual(loadTradeSettings(), DEFAULT_SETTINGS)
			saveTradeSettings(createTradeSettings(0.8, 45))
			assert.deepEqual(loadTradeSettings(), createTradeSettings(0.8, 45))

			const [key] = storage.keys()
			for (const damaged of ["{", "7", "[]", "{\"slippagePercent\":99,\"deadlineMinutes\":-1}"]) {
				storage.set(key, damaged)
				assert.deepEqual(loadTradeSettings(), DEFAULT_SETTINGS)
			}
		} finally {
			Reflect.deleteProperty(globalThis, "window")
		}
	})
})
