import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { keccak256 } from "ethers"
import { artifacts } from "hardhat"

const DEPLOYED_NAMES = ["DemoToken", "UniswapV3Factory", "UniswapV3LimitOrders", "UniswapV3Manager", "UniswapV3NFTManager", "UniswapV3Quoter"]
const CONTRACT_NAMES = [...DEPLOYED_NAMES, "UniswapV3Pool"]
const DIRECTORY = path.join("src", "app", "contracts")
const ABI_DIRECTORY = path.join(DIRECTORY, "abi")
const BYTECODE_DIRECTORY = path.join(DIRECTORY, "bytecode")

/** Writes a value as an indented JSON file. */
const writeJson = async (directory: string, name: string, value: unknown): Promise<void> =>
{
	await writeFile(path.join(directory, `${name}.json`), `${JSON.stringify(value, null, "\t")}\n`)
}

/** Copies the interface of a compiled contract to the web application. */
const exportAbi = async (name: string): Promise<void> =>
	writeJson(ABI_DIRECTORY, name, (await artifacts.readArtifact(name)).abi)

/** Copies the creation code of a compiled contract to the web application. */
const exportBytecode = async (name: string): Promise<void> =>
	writeJson(BYTECODE_DIRECTORY, name, { bytecode: (await artifacts.readArtifact(name)).bytecode })

/** Stores the hash of the code that the factory gives to its pools, from which the address of every pool follows. */
const exportPoolHash = async (): Promise<void> =>
	writeJson(DIRECTORY, "pool_code_hash", { poolCodeHash: keccak256((await artifacts.readArtifact("UniswapV3Pool")).bytecode) })

await Promise.all([ABI_DIRECTORY, BYTECODE_DIRECTORY].map((directory) => mkdir(directory, { recursive: true })))
await Promise.all([...CONTRACT_NAMES.map(exportAbi), ...DEPLOYED_NAMES.map(exportBytecode), exportPoolHash()])
console.log(`Exported ${CONTRACT_NAMES.length} contracts to ${DIRECTORY}`)
