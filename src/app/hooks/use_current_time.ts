import { useEffect, useState } from "react"

const TIME_BETWEEN_UPDATES = 30_000

/** Returns the time of the computer in seconds. */
const readClock = (): number =>
	Math.floor(Date.now() / 1000)

/** Returns the current time in seconds and keeps it up to date, so that ages on the page grow by themselves. */
export const useCurrentTime = (): number =>
{
	const [time, setTime] = useState(readClock)

	useEffect(() =>
	{
		const timer = setInterval(() => setTime(readClock()), TIME_BETWEEN_UPDATES)

		return () => clearInterval(timer)
	}, [])

	return time
}
