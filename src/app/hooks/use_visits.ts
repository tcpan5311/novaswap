import { useEffect, useState } from "react"

/** Counts how often the user has returned to the page from another window or tab. */
export const useVisits = (): number =>
{
	const [count, setCount] = useState(0)

	useEffect(() =>
	{
		const listening = new AbortController()
		window.addEventListener("focus", () => setCount((visits) => visits + 1), { signal: listening.signal })

		return () => listening.abort()
	}, [])

	return count
}
