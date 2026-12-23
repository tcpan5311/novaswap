import { Wallet } from "ethers"
import { NextResponse } from "next/server"
import { describeError } from "../../blockchain/errors"
import { isLocalChain } from "../../blockchain/local_chain"
import { RPC_URL, createReader, requestChainId } from "../../blockchain/rpc"
import { deployProtocol } from "../../server/deploy_protocol"
import { writeDeployment } from "../../server/deployment_file"

const LOCAL_DEPLOYER_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"

/** Creates an answer that reports a failure. */
const createFailure = (error: string, status: number): NextResponse =>
	NextResponse.json({ success: false, error }, { status })

/** Deploys all contracts to a chain and stores their addresses. */
const deployToChain = async (chainId: number): Promise<void> =>
{
	const provider = createReader(RPC_URL, chainId)
	try {
		await writeDeployment(await deployProtocol(new Wallet(LOCAL_DEPLOYER_KEY, provider), chainId))
	} finally {
		provider.destroy()
	}
}

/** Deploys all contracts, which this address allows for the local chain only. */
export const POST = async (): Promise<NextResponse> =>
{
	try {
		const chainId = await requestChainId(RPC_URL)
		if (!isLocalChain(chainId)) return createFailure("This page deploys to a local blockchain only. Use npm run deploy:sepolia.", 403)

		await deployToChain(chainId)

		return NextResponse.json({ success: true })
	} catch (error) {
		return createFailure(describeError(error), 500)
	}
}
