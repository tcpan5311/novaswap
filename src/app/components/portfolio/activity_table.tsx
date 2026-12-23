import {
	IconArrowDownLeft,
	IconArrowUpRight,
	IconArrowsExchange,
	IconCircleCheck,
	IconCircleX,
	IconClockDollar,
	IconCoins,
	IconRipple,
	IconStackPop,
	IconStackPush,
} from "@tabler/icons-react"
import type { Icon } from "@tabler/icons-react"
import { Column } from "primereact/column"
import { useMemo } from "react"
import type { ReactNode } from "react"
import type { Activity, ActivityKind } from "../../blockchain/activities"
import { useCurrentTime } from "../../hooks/use_current_time"
import { selectDeployment } from "../../redux/blockchain_selectors"
import { useAppSelector } from "../../redux/store"
import { formatActivityAmounts, formatAge, formatCounterparty, getActivityLabel, getExplorerPage, getReferenceTime } from "../../utils/activities"
import { shortenAddress } from "../../utils/formatting"
import { AppTable } from "../shared/app_table"
import type { TableRow } from "../shared/app_table"
import { CopyButton } from "../shared/copy_button"

const ICON_SIZE = 18
const ICONS: Record<ActivityKind, Icon> = {
	swap: IconArrowsExchange,
	send: IconArrowUpRight,
	receive: IconArrowDownLeft,
	create: IconRipple,
	add: IconStackPush,
	remove: IconStackPop,
	collect: IconCoins,
	place: IconClockDollar,
	fill: IconCircleCheck,
	cancel: IconCircleX,
}

interface ActivityRow extends TableRow {
	activity: Activity
	time: number
}

/** Creates the row of an activity. */
const createActivityRow = (activity: Activity): ActivityRow =>
	({ id: activity.hash, activity, time: activity.time })

interface ActivityNameProps {
	activity: Activity
	detail: string
	aside: ReactNode
}

/** Shows what has happened, with something on its right side and a line of details below. */
export const ActivityName = ({ activity, detail, aside }: ActivityNameProps): ReactNode =>
{
	const KindIcon = ICONS[activity.kind]

	return (
		<span className="flex items-center gap-3">
			<span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-600"><KindIcon size={ICON_SIZE} /></span>
			<span className="min-w-0 grow">
				<span className="flex items-baseline justify-between gap-3">
					<span className="font-semibold">{getActivityLabel(activity)}</span>
					{aside}
				</span>
				{detail !== "" && <span className="block text-sm text-gray-700">{detail}</span>}
			</span>
		</span>
	)
}

/** Shows the hash of a transaction, which leads to a block explorer when there is one for the chain. */
const TransactionHash = ({ hash }: { hash: string }): ReactNode =>
{
	const deployment = useAppSelector(selectDeployment)
	const page = deployment === null ? "" : getExplorerPage(hash, deployment.ChainId)
	const text = shortenAddress(hash)

	return (
		<span className="flex items-center justify-end gap-1">
			{page === "" ? text : <a className="text-purple-600 hover:underline" href={page} rel="noreferrer" target="_blank">{text}</a>}
			<CopyButton label="Copy transaction hash" text={hash} />
		</span>
	)
}

/** Shows how long ago something has happened, and the exact time under the pointer. */
const Age = ({ time, currentTime }: { time: number, currentTime: number }): ReactNode =>
{
	const moment = new Date(time * 1000)

	return <time dateTime={moment.toISOString()} title={moment.toLocaleString()}>{formatAge(time, currentTime)}</time>
}

/** Shows activities with their time, their amounts and their transaction. */
export const ActivityTable = ({ activities, rowsPerPage }: { activities: Activity[], rowsPerPage: number }): ReactNode =>
{
	const rows = useMemo(() => activities.map(createActivityRow), [activities])
	const currentTime = getReferenceTime(activities, useCurrentTime())

	return (
		<AppTable emptyText="Nothing matches your search." rows={rows} rowsPerPage={rowsPerPage} sortField="time" unit="activities" onOpen={null}>
			<Column body={({ activity }: ActivityRow) => <ActivityName activity={activity} aside={null} detail={formatCounterparty(activity)} />} header="Type" />
			<Column body={({ activity }: ActivityRow) => formatActivityAmounts(activity)} header="Amount" />
			<Column sortable align="right" body={({ time }: ActivityRow) => <Age currentTime={currentTime} time={time} />} field="time" header="Time" />
			<Column align="right" body={({ activity }: ActivityRow) => <TransactionHash hash={activity.hash} />} className="hidden sm:table-cell" header="Transaction" />
		</AppTable>
	)
}
