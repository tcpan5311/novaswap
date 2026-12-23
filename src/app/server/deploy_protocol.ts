import { Contract, ContractFactory, NonceManager, parseUnits } from "ethers"
import type { InterfaceAbi, Provider, Signer } from "ethers"
import { DEMO_TOKENS } from "../blockchain/demo_tokens"
import type { DemoToken } from "../blockchain/demo_tokens"
import { createDeployment } from "../blockchain/models"
import type { Deployment } from "../blockchain/models"
import { waitForReceipt } from "../blockchain/rpc"
import factoryAbi from "../contracts/abi/UniswapV3Factory.json"
import limitOrdersAbi from "../contracts/abi/UniswapV3LimitOrders.json"
import managerAbi from "../contracts/abi/UniswapV3Manager.json"
import nftManagerAbi from "../contracts/abi/UniswapV3NFTManager.json"
import quoterAbi from "../contracts/abi/UniswapV3Quoter.json"
import tokenAbi from "../contracts/abi/DemoToken.json"
import factoryCode from "../contracts/bytecode/UniswapV3Factory.json"
import limitOrdersCode from "../contracts/bytecode/UniswapV3LimitOrders.json"
import managerCode from "../contracts/bytecode/UniswapV3Manager.json"
import nftManagerCode from "../contracts/bytecode/UniswapV3NFTManager.json"
import quoterCode from "../contracts/bytecode/UniswapV3Quoter.json"
import tokenCode from "../contracts/bytecode/DemoToken.json"

const TOKEN_DECIMALS = 18
const TOKEN_SUPPLY = parseUnits("1000000", TOKEN_DECIMALS)
const MINT_GAS = 150_000

interface SentContract {
	address: string
	hash: string
}

/** Creates the record of a contract together with the last transaction that it needs. */
const createSentContract = (address: string, hash: string): SentContract =>
	({ address, hash })

/** Returns the connection of an account to the chain. */
const requireProvider = ({ provider }: Signer): Provider =>
{
	if (provider === null) throw new Error("The deployer is not connected to a blockchain")

	return provider
}

/** Sends the transaction that creates a contract, whose address is known at once. */
const sendContract = async (abi: InterfaceAbi, bytecode: string, parameters: unknown[], deployer: Signer): Promise<SentContract> =>
{
	const contract = await new ContractFactory(abi, bytecode, deployer).deploy(...parameters)
	const transaction = contract.deploymentTransaction()
	if (transaction === null) throw new Error("The deployment of a contract was not sent")

	return createSentContract(await contract.getAddress(), transaction.hash)
}

/** Creates a demo token that needs no approvals for the given contracts, and gives its whole supply to the deployer. */
const sendToken = async ({ name, symbol }: DemoToken, trustedSpenders: string[], deployer: Signer): Promise<SentContract> =>
{
	const { address } = await sendContract(tokenAbi, tokenCode.bytecode, [name, symbol, TOKEN_DECIMALS, trustedSpenders], deployer)
	const { hash } = await new Contract(address, tokenAbi, deployer).getFunction("mint").send(await deployer.getAddress(), TOKEN_SUPPLY, { gasLimit: MINT_GAS })

	return createSentContract(address, hash)
}

/** Waits until contracts are on the chain and returns their addresses. */
const confirmContracts = async (contracts: SentContract[], reader: Provider): Promise<string[]> =>
{
	const receipts = await Promise.all(contracts.map(({ hash }) => waitForReceipt(hash, reader)))
	if (receipts.some(({ status }) => status !== 1)) throw new Error("A transaction of the deployment has failed")

	return contracts.map(({ address }) => address)
}

/** Deploys all protocol contracts and then the demo tokens, which trust them, and returns their addresses. */
export const deployProtocol = async (signer: Signer, chainId: number): Promise<Deployment> =>
{
	const reader = requireProvider(signer)
	const block = await reader.getBlockNumber()
	const deployer = new NonceManager(signer)
	const [factory] = await confirmContracts([await sendContract(factoryAbi, factoryCode.bytecode, [], deployer)], reader)

	const swapManager = await sendContract(managerAbi, managerCode.bytecode, [factory], deployer)
	const [manager, nftManager, quoter, limitOrders] = await confirmContracts([
		swapManager,
		await sendContract(nftManagerAbi, nftManagerCode.bytecode, [factory], deployer),
		await sendContract(quoterAbi, quoterCode.bytecode, [factory], deployer),
		await sendContract(limitOrdersAbi, limitOrdersCode.bytecode, [swapManager.address], deployer),
	], reader)

	const tokens: SentContract[] = []
	for (const token of DEMO_TOKENS) {
		tokens.push(await sendToken(token, [manager, nftManager, limitOrders], deployer))
	}

	return createDeployment(chainId, block, [factory, manager, nftManager, quoter, limitOrders, ...await confirmContracts(tokens, reader)])
}
