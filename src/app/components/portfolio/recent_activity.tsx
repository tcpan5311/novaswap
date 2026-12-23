import { Card } from "primereact/card"
import type { ReactNode } from "react"
import type { Activity } from "../../blockchain/activities"
import { useActivities } from "../../hooks/use_activities"
import { useCurrentTime } from "../../hooks/use_current_time"
import { formatActivityAmounts, formatAge, getReferenceTime } from "../../utils/activities"
import { TableSkeleton } from "../shared/table_skeleton"
import { ActivityName } from "./activity_table"

const DAYS = 30
const ITEM_COUNT = 5
const CARD_STYLE = { root: { className: "rounded-xl border border-gray-300 bg-white px-5 py-2 shadow-sm" } }

/** Shows one activity with its amounts and its age. */
const ActivityItem = ({ activity, currentTime }: { activity: Activity, currentTime: number }): ReactNode =>
	<li className="py-3">
		<ActivityName
			activity={activity}
			aside={<span className="shrink-0 text-sm text-gray-600">{formatAge(activity.time, currentTime)}</span>}
			detail={formatActivityAmounts(activity)}
		/>
	</li>

/** Shows the last few things that the user has done. */
export const RecentActivity = (): ReactNode =>
{
	const activities = useActivities(DAYS)
	const currentTime = useCurrentTime()
	if (activities === null) return <TableSkeleton rowCount={ITEM_COUNT} />
	const referenceTime = getReferenceTime(activities, currentTime)

	return (
		<Card pt={CARD_STYLE}>
			{activities.length === 0
				? <p className="py-3 text-sm text-gray-700">You have not done anything in the last 30 days.</p>
				: (
					<ul className="divide-y divide-gray-200">
						{activities.slice(0, ITEM_COUNT).map((activity) =>
							<ActivityItem key={activity.hash} activity={activity} currentTime={referenceTime} />)}
					</ul>
				)}
		</Card>
	)
}
