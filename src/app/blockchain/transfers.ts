import { getTokenContract } from "./contracts"
import type { Token } from "./models"
import type { Session } from "./session"
import { runTransaction } from "./transactions"

export interface TransferRequest {
	token: Token
	recipient: string
	amount: bigint
}

/** Creates a request to send an amount of a token to another account. */
export const createTransferRequest = (token: Token, recipient: string, amount: bigint): TransferRequest =>
	({ token, recipient, amount })

/** Sends tokens from the wallet of the user to another account. */
export const transferTokens = async (session: Session, { token, recipient, amount }: TransferRequest): Promise<void> =>
	runTransaction(session, await getTokenContract(token.address, session.reader).transfer.populateTransaction(recipient, amount))
