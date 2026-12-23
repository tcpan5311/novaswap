import { existsSync } from "node:fs"
import hardhatEthers from "@nomicfoundation/hardhat-ethers"
import hardhatNodeTestRunner from "@nomicfoundation/hardhat-node-test-runner"
import { configVariable, defineConfig } from "hardhat/config"

if (existsSync(".env.local")) {
	process.loadEnvFile(".env.local")
}

const compiler = {
	version: "0.8.39",
	settings: {
		optimizer: { enabled: true, runs: 200 },
		evmVersion: "cancun",
	},
}

export default defineConfig({
	plugins: [hardhatEthers, hardhatNodeTestRunner],
	solidity: {
		profiles: { default: compiler, production: compiler },
	},
	networks: {
		sepolia: {
			type: "http",
			url: configVariable("SEPOLIA_RPC_URL"),
			accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
		},
	},
	paths: {
		tests: { nodejs: "./test/app" },
	},
	test: {
		solidity: {
			fuzz: { runs: 256 },
			invariant: { runs: 24, depth: 50, failOnRevert: true },
		},
	},
})
