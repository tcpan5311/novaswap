import { network } from "hardhat"
import { parseEther } from "ethers"
import type { JsonRpcProvider } from "ethers"
import { getTokenContract } from "../../src/app/blockchain/contracts"
import { createDepositRequest, depositLiquidity } from "../../src/app/blockchain/liquidity"
import { createPoolId, createTokenPair, getPairDecimals, getTokenAddresses, hasPrice } from "../../src/app/blockchain/models"
import type { Deployment, Pool, Quote, Token, TokenPair } from "../../src/app/blockchain/models"
import { loadPool, loadPools } from "../../src/app/blockchain/pools"
import { loadBestQuote } from "../../src/app/blockchain/quotes"
import { createReader } from "../../src/app/blockchain/rpc"
import { createSession } from "../../src/app/blockchain/session"
import type { BatchSender, Session } from "../../src/app/blockchain/session"
import { createSwapRequest, executeSwap } from "../../src/app/blockchain/swaps"
import type { SwapRequest } from "../../src/app/blockchain/swaps"
import { loadTokens } from "../../src/app/blockchain/tokens"
import { getTickSpacing } from "../../src/app/blockchain/fee_tiers"
import { getDepositAmounts } from "../../src/app/math/liquidity_math"
import { priceToSqrtRatio } from "../../src/app/math/price_math"
import { getFullRange } from "../../src/app/math/tick_math"
import type { TickRange } from "../../src/app/math/tick_math"
import { deployProtocol } from "../../src/app/server/deploy_protocol"

const CHAIN_ID = 31337
const STARTING_PRICE = "5000"
const DEADLINE_MINUTES = 30
const SLIPPAGE = 100

export interface Protocol {
	deployment: Deployment
	reader: JsonRpcProvider
	session: Session
	otherSession: Session
	ether: Token
	usdc: Token
	uniswap: Token
	tokens: Token[]
	pair: TokenPair
}

/** Stands for a wallet that cannot confirm several calls at once. */
export const refuseBatches: BatchSender = async () =>
	null

/** Deploys the whole protocol and gives a second user half of all tokens. */
const deployFixture = async (reader: JsonRpcProvider): Promise<Protocol> =>
{
	const [owner, other] = await Promise.all([reader.getSigner(0), reader.getSigner(1)])
	const deployment = await deployProtocol(owner, CHAIN_ID)
	const tokens = await loadTokens(getTokenAddresses(deployment), reader)
	const [ether, usdc, uniswap] = tokens
	for (const { address } of tokens) {
		await getTokenContract(address, owner).transfer(other.address, parseEther("500000"))
	}

	return {
		deployment,
		reader,
		session: createSession(owner.address, deployment, reader, owner, refuseBatches, DEADLINE_MINUTES),
		otherSession: createSession(other.address, deployment, reader, other, refuseBatches, DEADLINE_MINUTES),
		ether,
		usdc,
		uniswap,
		tokens,
		pair: createTokenPair(ether, usdc),
	}
}

/** Wraps a test so that it runs against a new chain of its own, reached over JSON-RPC like in the browser. */
export const withProtocol = (test: (protocol: Protocol) => Promise<void>): (() => Promise<void>) =>
	async () =>
	{
		const server = await network.createServer()
		const { address, port } = await server.listen()
		const reader = createReader(`http://${address}:${port}`, CHAIN_ID)
		try {
			await test(await deployFixture(reader))
		} finally {
			reader.destroy()
			await server.close()
		}
	}

/** Loads the pool of the ETH and USDC pair with the given fee. */
export const loadEtherPool = async (protocol: Protocol, fee: number): Promise<Pool> =>
	loadPool(createPoolId(protocol.pair, fee), protocol.deployment, protocol.reader)

/** Deposits an amount of ETH with the matching USDC, at a starting price of 5000 when the pool is new. */
export const depositEther = async (protocol: Protocol, session: Session, fee: number, range: TickRange, amount: string): Promise<void> =>
{
	const pool = await loadEtherPool(protocol, fee)
	const ratio = hasPrice(pool) ? pool.sqrtRatioX96 : priceToSqrtRatio(STARTING_PRICE, getPairDecimals(protocol.pair))
	const amounts = getDepositAmounts(ratio, range, "token0", parseEther(amount))

	await depositLiquidity(session, createDepositRequest(protocol.pair, fee, range, amounts, ratio, 100))
}

/** Opens a pool of two tokens over the full range, with an amount of the first one at a price in the second one. */
export const openPool = async (protocol: Protocol, tokenA: Token, tokenB: Token, fee: number, price: number, amountA: string): Promise<void> =>
{
	const pair = createTokenPair(tokenA, tokenB)
	const isFirst = pair.token0 === tokenA
	const range = getFullRange(getTickSpacing(fee))
	const ratio = priceToSqrtRatio(String(isFirst ? price : 1 / price), getPairDecimals(pair))
	const amounts = getDepositAmounts(ratio, range, isFirst ? "token0" : "token1", parseEther(amountA))

	await depositLiquidity(protocol.session, createDepositRequest(pair, fee, range, amounts, ratio, SLIPPAGE))
}

/** Asks for the best price of a swap among all pools. */
export const loadQuote = async (protocol: Protocol, request: SwapRequest): Promise<Quote | null> =>
{
	const { deployment, reader, tokens } = protocol
	const pools = await loadPools(tokens.map(({ address }) => address), deployment, reader)

	return loadBestQuote(request, tokens, pools, deployment, reader)
}

/** Sells an amount of one token for another one at the best price. */
export const sellTokens = async (protocol: Protocol, session: Session, sellToken: Token, buyToken: Token, amount: string): Promise<Quote> =>
{
	const request = createSwapRequest(sellToken, buyToken, "sell", parseEther(amount))
	const quote = await loadQuote(protocol, request)
	if (quote === null) throw new Error("No pool can serve this swap")
	await executeSwap(session, request, quote, SLIPPAGE)

	return quote
}

/** Lets a number of seconds pass on the simulated chain. */
export const passTime = async (protocol: Protocol, seconds: number): Promise<void> =>
{
	await protocol.reader.send("evm_increaseTime", [seconds])
	await protocol.reader.send("evm_mine", [])
}
