const FUNCTION_TYPES = ["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]
const EXPORT_TYPES = ["ExportDefaultDeclaration", "ExportNamedDeclaration"]
const MEMBER_TYPES = ["MethodDefinition", "Property", "PropertyDefinition"]
const SENTENCE = /^\* [A-Z][^\n]*\. $/

/** Tells whether a node is a function of any kind. */
const isFunction = (node) =>
	FUNCTION_TYPES.includes(node.type)

/** Tells whether a node lies inside the body of a function. */
const isNested = (sourceCode, node) =>
	sourceCode.getAncestors(node).some(isFunction)

/** Tells whether a node calls a function by its plain name, as in createAsyncThunk or memo. */
const isFunctionFactory = (node) =>
	node.type === "CallExpression" && node.callee.type === "Identifier"

/** Returns the export statement around a node, or the node itself when it is not exported. */
const withExport = (node) =>
	EXPORT_TYPES.includes(node.parent.type) ? node.parent : node

/** Returns the statement that defines a function by name, or null when the function has no name of its own. */
const findDefinition = (node) =>
{
	if (node.type === "FunctionDeclaration") return withExport(node)
	if (node.parent.type === "VariableDeclarator") return withExport(node.parent.parent)
	if (isFunctionFactory(node.parent) && node.parent.parent.type === "VariableDeclarator") return withExport(node.parent.parent.parent)

	return null
}

/** Returns the object or class member that holds a function, or null when there is none. */
const findMember = (node) =>
	MEMBER_TYPES.includes(node.parent.type) && node.parent.value === node ? node.parent : null

/** Tells whether a comment is a single sentence that ends on the line above a node. */
const isSentenceAbove = (comment, node) =>
{
	const touches = comment.loc.end.line === node.loc.start.line - 1
	const isSentence = comment.type === "Block" && SENTENCE.test(comment.value) && !/[.!?] [A-Z]/.test(comment.value)

	return touches && isSentence
}

/** Reports a function without its sentence and remembers the comments that belong to functions. */
const checkFunction = (context, accepted, node) =>
{
	const { sourceCode } = context
	const definition = findDefinition(node)
	const member = findMember(node)

	if (definition !== null && isNested(sourceCode, definition)) {
		if (!isFunctionFactory(node.parent)) context.report({ node: definition, messageId: "nested" })
		return
	}

	const target = definition === null ? member : definition
	if (target === null || isNested(sourceCode, target)) return

	const comments = sourceCode.getCommentsBefore(target)
	if (comments.length === 1 && isSentenceAbove(comments[0], target)) {
		accepted.add(comments[0])
		return
	}

	comments.forEach((comment) => accepted.add(comment))
	context.report({ node: target, messageId: "sentence" })
}

/** Reports every comment that does not belong to a function. */
const checkComments = (context, accepted) =>
{
	context.sourceCode.getAllComments()
		.filter((comment) => !accepted.has(comment))
		.forEach((comment) => context.report({ loc: comment.loc, messageId: "stray" }))
}

export const functionComment = {
	meta: {
		type: "suggestion",
		docs: { description: "Require one sentence above each function and no other comments" },
		schema: [],
		messages: {
			sentence: "A function needs exactly one sentence directly above it, written as /** Sentence. */",
			stray: "Only functions carry a comment, and it belongs directly above them",
			nested: "Move this function out of the enclosing one, so that it can carry its own sentence",
		},
	},

	/** Collects the comments of all functions and reports the rest once the file has been read. */
	create: (context) =>
	{
		const accepted = new Set()

		return {
			":function": (node) =>
				checkFunction(context, accepted, node),
			"Program:exit": () =>
				checkComments(context, accepted),
		}
	},
}
