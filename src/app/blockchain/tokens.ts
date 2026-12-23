import type { Provider } from "ethers"
import { createMemory } from "../utils/memory"
import { getTokenContract } from "./contracts"
import { createToken } from "./models"
import type { Token } from "./models"

const rememberToken = createMemory<Token>()

/** Asks a token for its description. */
const requestToken = async (address: string, reader: Provider): Promise<Token> =>
{
	const contract = getTokenContract(address, reader)
	const [name, symbol, decimals] = await Promise.all([contract.name(), contract.symbol(), contract.decimals()])

	return createToken(address, name, symbol, Number(decimals))
}

/** Loads the description of a token, which never changes. */
export const loadToken = async (address: string, reader: Provider): Promise<Token> =>
	rememberToken(reader, address, () => requestToken(address, reader))

/** Loads the descriptions of several tokens. */
export const loadTokens = async (addresses: string[], reader: Provider): Promise<Token[]> =>
	Promise.all(addresses.map((address) => loadToken(address, reader)))

/** Loads how much of each token an account holds, listed by token address. */
export const loadBalances = async (addresses: string[], owner: string, reader: Provider): Promise<Record<string, bigint>> =>
{
	const balances = await Promise.all(addresses.map((address) => getTokenContract(address, reader).balanceOf(owner)))

	return Object.fromEntries(addresses.map((address, index) => [address, balances[index]]))
}
