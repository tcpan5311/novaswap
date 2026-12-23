import type { ContractTransaction } from "ethers"
import type { ContractOf, MulticallMethods } from "./contracts"
import { createApproval, createLastingApproval, loadMissingPermissions, requestPermit } from "./permits"
import type { Spending } from "./permits"
import { waitForReceipt } from "./rpc"
import { createCall, loadCurrentTime } from "./session"
import type { Call, Session } from "./session"

const SECONDS_PER_MINUTE = 60
const GAS_MARGIN_PERCENT = 20n
const FULL_PERCENT = 100n

/** Repeats a failed transaction as a mere question, which fails again with the reason that the chain does not store. */
const explainFailure = async ({ account, reader }: Session, { data, to }: Call, block: number): Promise<void> =>
{
	await reader.call({ blockTag: block, data, from: account, to })
	throw new Error("The transaction failed on the blockchain")
}

/** Waits until a transaction has succeeded on the chain that the application reads. */
export const confirmTransaction = async (session: Session, hash: string, call: Call): Promise<void> =>
{
	const { blockNumber, status } = await waitForReceipt(hash, session.reader)
	if (status !== 1) await explainFailure(session, call, blockNumber)
}

/** Sends a call as a transaction, with some gas in reserve because prices may move until it is confirmed, and waits until it has succeeded. */
export const runTransaction = async (session: Session, call: Call): Promise<void> =>
{
	const gas = await session.reader.estimateGas({ from: session.account, to: call.to, data: call.data })
	const gasLimit = gas + gas * GAS_MARGIN_PERCENT / FULL_PERCENT

	await confirmTransaction(session, await session.signer.sendUncheckedTransaction({ to: call.to, data: call.data, gasLimit }), call)
}

/** Returns the time after which the transactions of a session must not take effect any more. */
const loadDeadline = async ({ deadlineMinutes, reader }: Session): Promise<number> =>
	await loadCurrentTime(reader) + deadlineMinutes * SECONDS_PER_MINUTE

/** Joins several calls to a contract into one, which has no effect at all when a part of it fails or the deadline has passed. */
const bundleCalls = async (contract: ContractOf<MulticallMethods>, deadline: number, calls: ContractTransaction[]): Promise<Call> =>
	createCall(await contract.getAddress(), contract.interface.encodeFunctionData("multicall", [deadline, calls.map(({ data }) => data)]))

/** Collects the signatures that let a contract spend the given tokens, and sends an approval for every token that accepts no signatures. */
const requestPermissions = async (session: Session, contract: ContractOf<MulticallMethods>, spendings: Spending[], deadline: number): Promise<Call[]> =>
{
	const spender = await contract.getAddress()
	const permits: Call[] = []
	for (const spending of spendings) {
		const permit = await requestPermit(spending, contract, deadline, session)
		if (permit === null) await runTransaction(session, createLastingApproval(spending, spender, session))
		else permits.push(permit)
	}

	return permits
}

/** Runs several calls to a contract as one transaction and asks the user for as few confirmations as the tokens and the wallet allow. */
export const runCalls = async (
	session: Session,
	contract: ContractOf<MulticallMethods>,
	calls: ContractTransaction[],
	spendings: Spending[],
): Promise<void> =>
{
	const spender = await contract.getAddress()
	const [deadline, missing] = await Promise.all([loadDeadline(session), loadMissingPermissions(session, spender, spendings)])
	const bundle = await bundleCalls(contract, deadline, calls)
	if (missing.length === 0) return runTransaction(session, bundle)

	const hash = await session.sendBatch([...missing.map((spending) => createApproval(spending, spender, session)), bundle])
	if (hash !== null) return confirmTransaction(session, hash, bundle)

	const permits = await requestPermissions(session, contract, missing, deadline)

	return runTransaction(session, await bundleCalls(contract, await loadDeadline(session), permits.concat(calls)))
}
