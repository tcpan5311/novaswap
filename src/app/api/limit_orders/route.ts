import { NextResponse } from "next/server"
import { describeError } from "../../blockchain/errors"
import { getReader } from "../../blockchain/rpc"
import { readDeployment } from "../../server/deployment_file"
import { fillOrders, findFiller } from "../../server/order_filler"

interface OrderReport {
	isReady: boolean
	filledCount: number
}

interface CheckQueue {
	lastCheck: Promise<OrderReport>
	waitingCheck: Promise<OrderReport> | null
}

/** Creates the report about a check of all orders, which needs an account that pays the network fees. */
const createReport = (isReady: boolean, filledCount: number): OrderReport =>
	({ isReady, filledCount })

const queue: CheckQueue = { lastCheck: Promise.resolve(createReport(false, 0)), waitingCheck: null }

/** Fills the orders whose price has been reached and closes the ones that have expired. */
const checkOrders = async (): Promise<OrderReport> =>
{
	queue.waitingCheck = null
	const deployment = await readDeployment()
	if (deployment === null) return createReport(false, 0)

	const reader = getReader(deployment.ChainId)
	const filler = await findFiller(deployment.ChainId, reader)

	return filler === null ? createReport(false, 0) : createReport(true, await fillOrders(deployment, filler, reader))
}

/** Checks all orders as soon as the current check is over, where all requests that arrive before then share the next one. */
const requestCheck = (): Promise<OrderReport> =>
{
	if (queue.waitingCheck !== null) return queue.waitingCheck

	const nextCheck = queue.lastCheck.then(checkOrders, checkOrders)
	queue.lastCheck = nextCheck
	queue.waitingCheck = nextCheck

	return nextCheck
}

/** Answers with the number of limit orders that have been filled, and tells whether anybody fills orders on this chain. */
export const POST = async (): Promise<NextResponse> =>
{
	try {
		return NextResponse.json(await requestCheck())
	} catch (error) {
		return NextResponse.json({ error: describeError(error) }, { status: 500 })
	}
}
