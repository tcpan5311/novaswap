import { bodyPosition } from "./body_position.mjs"
import { functionComment } from "./function_comment.mjs"

export const novaswapRules = {
	rules: {
		"body-position": bodyPosition,
		"function-comment": functionComment,
	},
}
