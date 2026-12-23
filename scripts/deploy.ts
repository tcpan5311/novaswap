import { network } from "hardhat"
import { deployProtocol } from "../src/app/server/deploy_protocol"
import { writeDeployment } from "../src/app/server/deployment_file"

const { ethers, networkName } = await network.create()
const [deployer] = await ethers.getSigners()
const { chainId } = await ethers.provider.getNetwork()

console.log(`Deploying to ${networkName} with chain id ${chainId} from ${deployer.address}`)
const deployment = await deployProtocol(deployer, Number(chainId))
await writeDeployment(deployment)
console.table(deployment)
console.log("Saved the addresses to deployment-address.json")
