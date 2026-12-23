import { ZeroAddress, getAddress, isAddress } from "ethers"
import type { Deployment, Token } from "../blockchain/models"
import { createTransferRequest } from "../blockchain/transfers"
import type { TransferRequest } from "../blockchain/transfers"
import { parseAmount } from "../utils/formatting"

export interface SendForm {
	token: Token | null
	text: string
	recipient: string
}

/** Creates the form for sending tokens from its three entries. */
export const createSendForm = (token: Token | null, text: string, recipient: string): SendForm =>
	({ token, text, recipient })

export const EMPTY_SEND_FORM = createSendForm(null, "", "")

/** Returns the address that a user has typed or pasted in its usual spelling, or an empty text when it is not an address. */
const readAddress = (text: string): string =>
	isAddress(text.trim()) ? getAddress(text.trim()) : ""

/** Tells whether an address belongs to the contracts of the application, where tokens would be lost. */
const isContractOfDeployment = (address: string, deployment: Deployment | null): boolean =>
	deployment !== null && Object.values(deployment).includes(address)

/** Returns the reason why the recipient of a transfer cannot be used, or an empty text when it can or when nothing has been entered. */
export const getRecipientObstacle = (recipient: string, account: string, deployment: Deployment | null): string =>
{
	if (recipient.trim() === "") return ""

	const address = readAddress(recipient)
	if (address === "" || address === ZeroAddress) return "Invalid address"
	if (address === account) return "This is your own address"

	return isContractOfDeployment(address, deployment) ? "Tokens would be lost in this contract" : ""
}

/** Returns the transfer that a form describes, or null as long as it is incomplete. */
export const getTransferRequest = ({ recipient, text, token }: SendForm): TransferRequest | null =>
{
	const address = readAddress(recipient)
	if (token === null || address === "") return null

	const amount = parseAmount(text, token.decimals)

	return amount === 0n ? null : createTransferRequest(token, address, amount)
}

/** Returns the reason why a transfer cannot start, or an empty text when nothing is in its way. */
export const getSendObstacle = (form: SendForm, balance: bigint, account: string, deployment: Deployment | null): string =>
{
	const amount = form.token === null ? 0n : parseAmount(form.text, form.token.decimals)
	if (amount === 0n) return "Incomplete fields"
	if (amount > balance) return "Insufficient tokens"

	return form.recipient.trim() === "" ? "Incomplete fields" : getRecipientObstacle(form.recipient, account, deployment)
}
