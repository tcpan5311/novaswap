import { MaxUint256, Signature, TypedDataEncoder, isCallException, isError } from "ethers"
import type { TypedDataDomain } from "ethers"
import { getTokenContract } from "./contracts"
import type { ContractOf, MulticallMethods } from "./contracts"
import { createCall } from "./session"
import type { Call, Session } from "./session"

const DOMAIN_VERSIONS = ["1", "2"]
const PERMIT_TYPES = {
	Permit: [
		{ name: "owner", type: "address" },
		{ name: "spender", type: "address" },
		{ name: "value", type: "uint256" },
		{ name: "nonce", type: "uint256" },
		{ name: "deadline", type: "uint256" },
	],
}

export interface Spending {
	tokenAddress: string
	amount: bigint
}

/** Creates the need of an operation to spend an amount of a token. */
export const createSpending = (tokenAddress: string, amount: bigint): Spending =>
	({ tokenAddress, amount })

/** Returns the tokens that a contract needs but may not spend yet. */
export const loadMissingPermissions = async ({ account, reader }: Session, spender: string, spendings: Spending[]): Promise<Spending[]> =>
{
	const allowances = await Promise.all(spendings.map(({ tokenAddress }) => getTokenContract(tokenAddress, reader).allowance(account, spender)))

	return spendings.filter(({ amount }, index) => allowances[index] < amount)
}

/** Creates the call that lets a contract spend an amount of a token. */
export const createApproval = ({ tokenAddress, amount }: Spending, spender: string, { reader }: Session): Call =>
	createCall(tokenAddress, getTokenContract(tokenAddress, reader).interface.encodeFunctionData("approve", [spender, amount]))

/** Creates the call that lets a contract spend a token without a limit, so that the user is not asked again. */
export const createLastingApproval = ({ tokenAddress }: Spending, spender: string, session: Session): Call =>
	createApproval(createSpending(tokenAddress, MaxUint256), spender, session)

/** Returns the domain in which a token accepts signatures in place of approvals, or null when it does not accept any. */
const findPermitDomain = async (tokenAddress: string, { deployment, reader }: Session): Promise<TypedDataDomain | null> =>
{
	try {
		const contract = getTokenContract(tokenAddress, reader)
		const [name, separator] = await Promise.all([contract.name(), contract.DOMAIN_SEPARATOR()])
		const domain = DOMAIN_VERSIONS
			.map((version): TypedDataDomain => ({ name, version, chainId: deployment.ChainId, verifyingContract: tokenAddress }))
			.find((candidate) => TypedDataEncoder.hashDomain(candidate) === separator)

		return domain ? domain : null
	} catch (error) {
		if (isCallException(error) || isError(error, "BAD_DATA")) return null
		throw error
	}
}

/** Asks for a signature that lets a contract spend a token without a limit and returns the call that presents it, or null when the token accepts none. */
export const requestPermit = async (
	{ tokenAddress }: Spending,
	contract: ContractOf<MulticallMethods>,
	deadline: number,
	session: Session,
): Promise<Call | null> =>
{
	const domain = await findPermitDomain(tokenAddress, session)
	if (domain === null) return null

	const { account, reader, signer } = session
	const [spender, nonce] = await Promise.all([contract.getAddress(), getTokenContract(tokenAddress, reader).nonces(account)])
	const permission = { owner: account, spender, value: MaxUint256, nonce, deadline }
	const { r, s, v } = Signature.from(await signer.signTypedData(domain, PERMIT_TYPES, permission))

	return createCall(spender, contract.interface.encodeFunctionData("selfPermitIfNecessary", [tokenAddress, MaxUint256, deadline, v, r, s]))
}
