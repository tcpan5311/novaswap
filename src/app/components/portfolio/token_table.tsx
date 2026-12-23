import { Column } from "primereact/column"
import { useMemo } from "react"
import type { ReactNode } from "react"
import { formatDollars, formatPercent, formatShortAmount, formatShortDollars } from "../../utils/formatting"
import type { Holding, Portfolio } from "../../utils/portfolio"
import { getTokenColor } from "../../utils/tokens"
import { AppTable } from "../shared/app_table"
import type { TableRow } from "../shared/app_table"
import { TokenBadge } from "../shared/token_badge"

const FULL_PERCENT = 100

interface TokenRow extends TableRow {
	holding: Holding
	price: number
	value: number
	percent: number
}

/** Creates the row of a token with its share of everything in the wallet, where an unknown price counts as zero when the table is sorted. */
const createTokenRow = (holding: Holding, total: number): TokenRow =>
{
	const value = holding.value === null ? 0 : holding.value

	return {
		id: holding.token.address,
		holding,
		price: holding.price === null ? 0 : holding.price,
		value,
		percent: total === 0 ? 0 : value / total * FULL_PERCENT,
	}
}

/** Shows the mark, the name and the symbol of a token. */
const TokenName = ({ holding: { token } }: TokenRow): ReactNode =>
	<span className="flex items-center gap-3">
		<TokenBadge symbol={token.symbol} />
		<span>
			<span className="block font-semibold">{token.name}</span>
			<span className="block text-sm text-gray-600">{token.symbol}</span>
		</span>
	</span>

/** Shows the share of a token as a bar with its percentage. */
const TokenShare = ({ holding: { token }, percent }: TokenRow): ReactNode =>
	<span className="flex items-center justify-end gap-3">
		<span aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
			<span className="block h-full rounded-full" style={{ backgroundColor: getTokenColor(token.symbol), width: `${percent}%` }} />
		</span>
		<span className="w-14">{formatPercent(percent)}</span>
	</span>

interface TokenTableProps {
	portfolio: Portfolio
	hasShares: boolean
}

/** Shows the tokens in the wallet with their price, their value and, where there is room for it, their share. */
export const TokenTable = ({ portfolio: { holdings, tokenValue }, hasShares }: TokenTableProps): ReactNode =>
{
	const rows = useMemo(() => holdings.map((holding) => createTokenRow(holding, tokenValue)), [holdings, tokenValue])

	return (
		<AppTable emptyText="Your wallet holds no tokens." rows={rows} rowsPerPage={rows.length} sortField="value" unit="tokens" onOpen={null}>
			<Column body={TokenName} header="Token" />
			<Column sortable align="right" body={({ holding }: TokenRow) => formatDollars(holding.price)} className="hidden sm:table-cell" field="price" header="Price" />
			<Column align="right" body={({ holding }: TokenRow) => formatShortAmount(holding.balance, holding.token)} header="Balance" />
			<Column sortable align="right" body={({ holding, value }: TokenRow) => holding.value === null ? "N/A" : formatShortDollars(value)} field="value" header="Value" />
			<Column align="right" body={TokenShare} className={hasShares ? "hidden lg:table-cell" : "hidden"} header="Share" />
		</AppTable>
	)
}
