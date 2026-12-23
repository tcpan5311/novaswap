import assert from "node:assert/strict"
import { globSync } from "node:fs"
import { describe, it } from "node:test"
import nextConfig from "../../next.config"
import { API_ADDRESSES } from "../../src/app/utils/api_addresses"
import { PAGE_ADDRESSES } from "../../src/app/utils/page_addresses"

const DEPLOYMENT_PAGE = "/deploy_contract"

/** Returns the addresses of all files with a name, as they follow from their folders. */
const findAddresses = (fileName: string): string[] =>
	globSync(`**/${fileName}`, { cwd: "src/app" }).map((file) => `/${file.replaceAll("\\", "/").replace(fileName, "").replace(/\/$/, "")}`)

describe("addresses", () =>
{
	it("include every page that the development server prepares, apart from the one for the deployment", () =>
	{
		assert.deepEqual(PAGE_ADDRESSES.concat(DEPLOYMENT_PAGE).sort(), findAddresses("page.tsx").sort())
	})

	it("include every route of the server", () =>
	{
		assert.deepEqual(Object.values(API_ADDRESSES).sort(), findAddresses("route.ts").sort())
	})

	it("lead from earlier pages to the ones that have taken their place", async () =>
	{
		const redirects = nextConfig.redirects ? await nextConfig.redirects() : []

		assert.ok(redirects.length > 0)
		assert.ok(redirects.every(({ destination }) => PAGE_ADDRESSES.includes(destination)))
		assert.ok(redirects.every(({ source }) => !PAGE_ADDRESSES.includes(source)))
	})
})
