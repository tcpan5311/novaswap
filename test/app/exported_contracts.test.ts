import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"
import { artifacts } from "hardhat"
import { getFactoryContract } from "../../src/app/blockchain/contracts"
import { createPoolIds, getTokenAddresses } from "../../src/app/blockchain/models"
import { getPoolAddress } from "../../src/app/blockchain/pools"
import { withProtocol } from "../helpers/protocol_fixture"

const DEPLOYED_NAMES = ["DemoToken", "UniswapV3Factory", "UniswapV3LimitOrders", "UniswapV3Manager", "UniswapV3NFTManager", "UniswapV3Quoter"]
const CONTRACT_NAMES = [...DEPLOYED_NAMES, "UniswapV3Pool"]

/** Reads one of the contract files that the web application uses. */
const readExport = async (folder: string, name: string): Promise<unknown> =>
	JSON.parse(await readFile(`src/app/contracts/${folder}/${name}.json`, "utf-8"))

describe("exported contracts", () =>
{
	it("match the compiled contracts, which npm run compile takes care of", async () =>
	{
		for (const name of CONTRACT_NAMES) {
			assert.deepEqual(await readExport("abi", name), (await artifacts.readArtifact(name)).abi)
		}
		for (const name of DEPLOYED_NAMES) {
			assert.deepEqual(await readExport("bytecode", name), { bytecode: (await artifacts.readArtifact(name)).bytecode })
		}
	})

	it("give every pool the address at which the factory creates it", withProtocol(async ({ deployment, session }) =>
	{
		const factory = getFactoryContract(deployment.UniswapV3FactoryAddress, session.signer)
		const ids = createPoolIds(getTokenAddresses(deployment))
		assert.equal(ids.length, 12)
		for (const id of ids) {
			await factory.createPool(id.token1Address, id.token0Address, id.fee)
			assert.equal(getPoolAddress(id, deployment), await factory.getPoolAddress(id.token0Address, id.token1Address, id.fee))
		}
	}))
})
