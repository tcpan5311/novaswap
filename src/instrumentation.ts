import { API_ADDRESSES } from "./app/utils/api_addresses"
import { PAGE_ADDRESSES } from "./app/utils/page_addresses"

/** Asks the server for something and waits until the whole answer has arrived. */
const request = async (address: string, method: "GET" | "OPTIONS"): Promise<void> =>
{
	const answer = await fetch(address, { method })
	await answer.arrayBuffer()
}

/** Asks the server for every page and every route once, one after another, so that it compiles them. */
const prepareAddresses = async (origin: string): Promise<void> =>
{
	for (const address of PAGE_ADDRESSES) await request(origin + address, "GET")
	for (const address of Object.values(API_ADDRESSES)) await request(origin + address, "OPTIONS")
}

/** Has the development server compile everything right after its start instead of on the first visit of each page, which a finished build does not need. */
export const register = (): void =>
{
	if (process.env.NODE_ENV === "development") prepareAddresses(`http://localhost:${process.env.PORT}`).catch(() => null)
}
