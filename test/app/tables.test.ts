import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { PrimeReactProvider } from "primereact/api"
import { Column } from "primereact/column"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { AppTable } from "../../src/app/components/shared/app_table"
import type { TableRow } from "../../src/app/components/shared/app_table"
import { PRIME_THEME } from "../../src/app/theme/prime_theme"

/** Creates rows with ascending numbers. */
const createRows = (count: number): TableRow[] =>
	Array.from({ length: count }, (_, index) => ({ id: String(index + 1) }))

/** Draws a table with a column of names and a column of numbers. */
const drawTable = (rows: TableRow[]): string =>
	renderToStaticMarkup(createElement(PrimeReactProvider, {
		value: { unstyled: true, pt: PRIME_THEME },
		children: createElement(AppTable, {
			emptyText: "Nothing matches your search.",
			rows,
			rowsPerPage: 5,
			sortField: "id",
			unit: "rows",
			children: [
				createElement(Column, { key: "name", field: "id", header: "Name" }),
				createElement(Column, { key: "number", align: "right", field: "id", header: "Number", sortable: true }),
			],
			onOpen: null,
		}),
	}))

describe("tables", () =>
{
	it("place numbers below each other on the right side", () =>
	{
		const table = drawTable(createRows(3))

		assert.equal(table.split("tabular-nums").length - 1, 3)
		assert.ok(!table.includes("Nothing matches your search."))
	})

	it("explain why they are empty", () =>
	{
		assert.ok(drawTable([]).includes("Nothing matches your search."))
	})

	it("tell which rows they show when there are several pages", () =>
	{
		assert.ok(drawTable(createRows(12)).includes("1 to 5 of 12 rows"))
		assert.ok(!drawTable(createRows(5)).includes("of 5 rows"))
	})
})
