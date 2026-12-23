const FUNCTION_TYPES = ["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]
const CONTINUATIONS = ["else", "catch", "finally"]

/** Returns the indentation of the line on which a node starts. */
const indentationOf = (sourceCode, node) =>
	sourceCode.lines[node.loc.start.line - 1].match(/^\s*/)[0]

/** Reports a token that has to follow the previous one after the given text. */
const reportPosition = (context, previous, token, messageId, separator) =>
{
	context.report({
		loc: token.loc,
		messageId,
		fix: (fixer) =>
			fixer.replaceTextRange([previous.range[1], token.range[0]], separator),
	})
}

/** Requires the body of a function to start on a line of its own, below the start of the function. */
const checkFunctionBrace = (context, block) =>
{
	const { sourceCode } = context
	const brace = sourceCode.getFirstToken(block)
	const previous = sourceCode.getTokenBefore(brace)

	if (previous.loc.end.line === brace.loc.start.line) {
		reportPosition(context, previous, brace, "functionBrace", `\n${indentationOf(sourceCode, block.parent)}`)
	}
}

/** Requires the block of a statement to start on the line of that statement. */
const checkStatementBrace = (context, block) =>
{
	const { sourceCode } = context
	const brace = sourceCode.getFirstToken(block)
	const previous = sourceCode.getTokenBefore(brace)

	if (previous !== null && previous.loc.end.line !== brace.loc.start.line) {
		reportPosition(context, previous, brace, "statementBrace", " ")
	}
}

/** Requires the next part of a statement to start on the line where the previous block ends. */
const checkContinuation = (context, block) =>
{
	const { sourceCode } = context
	const brace = sourceCode.getLastToken(block)
	const next = sourceCode.getTokenAfter(brace)
	const continues = next !== null && CONTINUATIONS.includes(next.value)

	if (continues && next.loc.start.line !== brace.loc.end.line) {
		reportPosition(context, brace, next, "continuation", " ")
	}
}

/** Tells whether a function carries a name of its own, as a definition or as a member of an object. */
const isNamed = (node) =>
{
	const { parent } = node

	return parent.type === "VariableDeclarator" || (parent.type === "Property" && parent.value === node)
}

/** Requires the expression that a named function returns to start on a line of its own. */
const checkExpressionBody = (context, node) =>
{
	const { sourceCode } = context
	if (node.body.type === "BlockStatement" || !isNamed(node)) return

	const arrow = sourceCode.getTokenBefore(node.body, (token) => token.value === "=>")
	const first = sourceCode.getTokenAfter(arrow)
	if (arrow.loc.end.line === first.loc.start.line) {
		reportPosition(context, arrow, first, "functionBody", `\n${indentationOf(sourceCode, node)}\t`)
	}
}

/** Checks the position of the braces around one block. */
const checkBlock = (context, block) =>
{
	if (FUNCTION_TYPES.includes(block.parent.type)) {
		checkFunctionBrace(context, block)
		return
	}
	if (["BlockStatement", "Program"].includes(block.parent.type)) return

	checkStatementBrace(context, block)
	checkContinuation(context, block)
}

export const bodyPosition = {
	meta: {
		type: "layout",
		docs: { description: "Put the braces of functions on their own line and all others behind their statement" },
		fixable: "whitespace",
		schema: [],
		messages: {
			functionBody: "The value of a named function starts on its own line",
			functionBrace: "The body of a function starts on its own line",
			statementBrace: "The block of a statement starts on the same line as the statement",
			continuation: "This part of the statement starts on the line of the closing brace",
		},
	},

	/** Checks every function and every block of a file. */
	create: (context) =>
		({
			ArrowFunctionExpression: (node) =>
				checkExpressionBody(context, node),
			BlockStatement: (block) =>
				checkBlock(context, block),
		}),
}
