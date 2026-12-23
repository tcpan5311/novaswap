import nextPlugin from "@next/eslint-plugin-next"
import stylistic from "@stylistic/eslint-plugin"
import reactHooks from "eslint-plugin-react-hooks"
import { defineConfig, globalIgnores } from "eslint/config"
import tseslint from "typescript-eslint"
import { novaswapRules } from "./eslint_rules/index.mjs"

const PROHIBITED_SYNTAX = [
	{ selector: "ChainExpression", message: "Optional chaining is not allowed. Check the value first." },
	{ selector: "LogicalExpression[operator='??']", message: "Nullish coalescing is not allowed. Give the value a default." },
	{ selector: "AssignmentExpression[operator='??=']", message: "Nullish assignment is not allowed. Give the value a default." },
	{ selector: "TSUndefinedKeyword", message: "The undefined type is not allowed. Use a default, or null for a meaningful absence." },
	{ selector: "TSPropertySignature[optional=true]", message: "Every property has to be required." },
	{ selector: "TSMethodSignature[optional=true]", message: "Every method has to be required." },
	{ selector: "PropertyDefinition[optional=true]", message: "Every property has to be required." },
	{ selector: "TSOptionalType", message: "Every element of a tuple has to be required." },
	{ selector: ":function > Identifier.params[optional=true]", message: "Every parameter has to be required." },
	{ selector: "TSTypeReference[typeName.name='Partial']", message: "Partial objects are not allowed." },
	{ selector: "ForStatement", message: "Use for...of or an array method instead of a counting loop." },
]

export default defineConfig([
	globalIgnores([".next/**", "artifacts/**", "cache/**", "coverage/**", "node_modules/**", "next-env.d.ts"]),
	tseslint.configs.recommended,
	{
		files: ["**/*.{ts,tsx,mjs}"],
		plugins: {
			"@next/next": nextPlugin,
			"@stylistic": stylistic,
			"novaswap": novaswapRules,
			"react-hooks": reactHooks,
		},
		rules: {
			...nextPlugin.configs.recommended.rules,
			...nextPlugin.configs["core-web-vitals"].rules,
			...reactHooks.configs.recommended.rules,
			"@stylistic/arrow-parens": ["error", "always"],
			"@stylistic/arrow-spacing": "error",
			"@stylistic/comma-dangle": ["error", "always-multiline"],
			"@stylistic/comma-spacing": "error",
			"@stylistic/eol-last": "error",
			"@stylistic/indent": ["error", "tab", { SwitchCase: 1 }],
			"@stylistic/jsx-closing-bracket-location": "error",
			"@stylistic/jsx-first-prop-new-line": ["error", "multiline"],
			"@stylistic/jsx-max-props-per-line": ["error", { maximum: { single: 6, multi: 1 } }],
			"@stylistic/jsx-quotes": ["error", "prefer-double"],
			"@stylistic/key-spacing": "error",
			"@stylistic/keyword-spacing": "error",
			"@stylistic/list-style": ["error", {
				singleLine: { spacing: "never" },
				overrides: { "{}": { singleLine: { spacing: "always" } } },
			}],
			"@stylistic/max-len": ["error", { code: 160, tabWidth: 4, ignoreStrings: true, ignoreTemplateLiterals: true, ignoreUrls: true }],
			"@stylistic/member-delimiter-style": ["error", {
				multiline: { delimiter: "none" },
				singleline: { delimiter: "comma", requireLast: false },
			}],
			"@stylistic/no-extra-semi": "error",
			"@stylistic/no-mixed-spaces-and-tabs": "error",
			"@stylistic/no-multi-spaces": "error",
			"@stylistic/no-multiple-empty-lines": ["error", { max: 1, maxBOF: 0, maxEOF: 0 }],
			"@stylistic/no-trailing-spaces": "error",
			"@stylistic/quotes": ["error", "double", { avoidEscape: true }],
			"@stylistic/semi": ["error", "never"],
			"@stylistic/space-before-blocks": "error",
			"@stylistic/space-in-parens": "error",
			"@stylistic/space-infix-ops": "error",
			"@stylistic/type-annotation-spacing": "error",
			"@typescript-eslint/consistent-type-imports": "error",
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/no-non-null-assertion": "error",
			"curly": ["error", "multi-line"],
			"eqeqeq": "error",
			"no-console": "error",
			"no-restricted-syntax": ["error", ...PROHIBITED_SYNTAX],
			"no-undefined": "error",
			"no-unexpected-multiline": "error",
			"no-var": "error",
			"no-void": "error",
			"novaswap/body-position": "error",
			"novaswap/function-comment": "error",
			"object-shorthand": ["error", "properties"],
			"prefer-const": "error",
		},
	},
	{
		files: ["**/*.{ts,tsx}"],
		rules: {
			"@typescript-eslint/explicit-function-return-type": ["error", { allowExpressions: true, allowTypedFunctionExpressions: true }],
		},
	},
	{
		files: ["scripts/**/*.ts"],
		rules: { "no-console": "off" },
	},
])
