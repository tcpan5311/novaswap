import { BrowserProvider, getAddress, toQuantity } from "ethers"
import type { Eip1193Provider, JsonRpcSigner } from "ethers"
import { sendBatch } from "./batches"
import { readErrorCodes } from "./errors"
import { catchUpWithWallet, isLocalChain } from "./local_chain"
import { RPC_URL, getReader } from "./rpc"
import type { Call } from "./session"

type AccountsListener = (accounts: string[]) => void

export interface WalletProvider extends Eip1193Provider {
	on: (event: "accountsChanged", listener: AccountsListener) => unknown
	removeListener: (event: "accountsChanged", listener: AccountsListener) => unknown
}

export interface WalletAnnouncement {
	info: { rdns: string }
	provider: WalletProvider
}

interface WalletState {
	provider: WalletProvider | null
}

const ANNOUNCEMENT_DELAY = 100
const METAMASK_ID = "io.metamask"
const UNKNOWN_CHAIN_CODES = [4902, -32603]
const REMEMBERED_KEY = "novaswap.connected"
const APPLICATION_NAME = "Novaswap"

export const NO_ACCOUNT = ""

const wallet: WalletState = { provider: null }

/** Tells whether an announcement comes from MetaMask. */
const isMetaMask = ({ info }: WalletAnnouncement): boolean =>
	info.rdns.startsWith(METAMASK_ID)

/** Collects the wallets that are installed as browser extensions, which is over as soon as MetaMask has introduced itself. */
const collectAnnouncements = async (): Promise<WalletAnnouncement[]> =>
	new Promise((resolve) =>
	{
		const announcements: WalletAnnouncement[] = []
		const listening = new AbortController()
		const timer = setTimeout(() => listening.abort(), ANNOUNCEMENT_DELAY)
		listening.signal.addEventListener("abort", () => resolve(announcements))
		window.addEventListener("eip6963:announceProvider", ({ detail }) =>
		{
			announcements.push(detail)
			if (!isMetaMask(detail)) return
			clearTimeout(timer)
			listening.abort()
		}, { signal: listening.signal })
		window.dispatchEvent(new Event("eip6963:requestProvider"))
	})

/** Returns the wallet extension of the browser, preferably MetaMask, or null when none is installed. */
const findInstalledWallet = async (): Promise<WalletProvider | null> =>
{
	const announcements = await collectAnnouncements()
	const metaMask = announcements.find(isMetaMask)
	if (metaMask) return metaMask.provider
	if (window.ethereum) return window.ethereum

	return announcements.length > 0 ? announcements[0].provider : null
}

/** Opens the connection dialog of MetaMask for browsers without a wallet extension. */
const connectRemoteWallet = async (chainId: number): Promise<WalletProvider> =>
{
	const { createEVMClient } = await import("@metamask/connect-evm")
	const chain: `0x${string}` = `0x${chainId.toString(16)}`
	const client = await createEVMClient({
		analytics: { enabled: false },
		api: { supportedNetworks: { [chain]: RPC_URL } },
		dapp: { name: APPLICATION_NAME, url: window.location.origin },
		skipAutoAnnounce: true,
	})
	await client.connect({ chainIds: [chain] })

	return client.getProvider()
}

/** Asks a wallet for its accounts and returns the first one, or an empty text when it shares none. */
const requestAccount = async (provider: WalletProvider, method: "eth_accounts" | "eth_requestAccounts"): Promise<string> =>
{
	const accounts: unknown = await provider.request({ method })
	if (!Array.isArray(accounts) || accounts.length === 0) return NO_ACCOUNT

	return getAddress(String(accounts[0]))
}

/** Adds the chain of the contracts to a wallet that does not know it. */
const addChain = async (provider: WalletProvider, chainId: number): Promise<void> =>
{
	await provider.request({
		method: "wallet_addEthereumChain",
		params: [{
			chainId: toQuantity(chainId),
			chainName: `${APPLICATION_NAME} ${chainId}`,
			nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
			rpcUrls: [RPC_URL],
		}],
	})
}

/** Returns the id of the chain that a wallet uses at the moment. */
const requestWalletChain = async (provider: WalletProvider): Promise<number> =>
	Number(await provider.request({ method: "eth_chainId" }))

/** Moves a wallet to the chain that holds the contracts, unless it is there already. */
const switchChain = async (provider: WalletProvider, chainId: number): Promise<void> =>
{
	if (await requestWalletChain(provider) === chainId) return

	try {
		await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: toQuantity(chainId) }] })
	} catch (error) {
		if (!readErrorCodes(error).some((code) => UNKNOWN_CHAIN_CODES.includes(code))) throw error
		await addChain(provider, chainId)
	}
	if (await requestWalletChain(provider) !== chainId) throw new Error(`Switch your wallet to the network with the chain id ${chainId} and try again.`)
}

/** Asks the user for access to an account, prepares the wallet for the chain of the contracts and returns the address of the account. */
export const connectToWallet = async (chainId: number): Promise<string> =>
{
	const installed = await findInstalledWallet()
	const provider = installed === null ? await connectRemoteWallet(chainId) : installed
	const account = await requestAccount(provider, "eth_requestAccounts")
	if (account === NO_ACCOUNT) throw new Error("The wallet did not share an account")

	wallet.provider = provider
	window.localStorage.setItem(REMEMBERED_KEY, "true")
	await switchChain(provider, chainId).catch(() => null)

	return account
}

/** Returns the account of a wallet that was connected before, without asking the user, or an empty text. */
export const restoreWallet = async (): Promise<string> =>
{
	if (window.localStorage.getItem(REMEMBERED_KEY) === null) return NO_ACCOUNT

	const installed = await findInstalledWallet()
	if (installed === null) return NO_ACCOUNT

	wallet.provider = installed

	return requestAccount(installed, "eth_accounts")
}

/** Gives up the access to the wallet and forgets the connection. */
export const disconnectFromWallet = async (): Promise<void> =>
{
	const { provider } = wallet
	wallet.provider = null
	window.localStorage.removeItem(REMEMBERED_KEY)
	if (provider === null) return

	await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => null)
}

/** Has several calls confirmed by the connected wallet at once and returns the hash of their transaction, or null when the wallet cannot do that. */
export const sendWalletBatch = async (account: string, chainId: number, calls: Call[]): Promise<string | null> =>
	wallet.provider === null ? null : sendBatch(wallet.provider, account, chainId, calls)

/** Returns the signer of an account after moving the wallet to the chain of the contracts. */
export const getWalletSigner = async (account: string, chainId: number): Promise<JsonRpcSigner> =>
{
	if (wallet.provider === null) throw new Error("Connect your wallet first")
	await switchChain(wallet.provider, chainId)
	if (isLocalChain(chainId)) await catchUpWithWallet(wallet.provider, account, getReader(chainId))

	return new BrowserProvider(wallet.provider, chainId).getSigner(account)
}

/** Creates a listener that passes on the first account of a wallet, or an empty text when it shares none. */
const createAccountsListener = (onChange: (account: string) => void): AccountsListener =>
	(accounts) => onChange(accounts.length > 0 ? getAddress(accounts[0]) : NO_ACCOUNT)

/** Reports every change of the selected account and returns a function that ends the reports. */
export const watchAccount = (onChange: (account: string) => void): (() => void) =>
{
	const { provider } = wallet
	if (provider === null) return () => null

	const listener = createAccountsListener(onChange)
	provider.on("accountsChanged", listener)

	return () => provider.removeListener("accountsChanged", listener)
}
