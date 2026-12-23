export interface DemoToken {
	name: string
	symbol: string
}

/** Creates the description of a demo token. */
const createDemoToken = (name: string, symbol: string): DemoToken =>
	({ name, symbol })

export const DEMO_TOKENS = [createDemoToken("Ether", "ETH"), createDemoToken("USDC", "USDC"), createDemoToken("Uniswap", "UNI")]
