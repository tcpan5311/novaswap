import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { parseDeployment } from "../blockchain/models"
import type { Deployment } from "../blockchain/models"

const FILE_PATH = path.join(process.cwd(), "deployment-address.json")

/** Reads the addresses of the latest deployment, or returns null when they are missing or invalid. */
export const readDeployment = async (): Promise<Deployment | null> =>
{
	try {
		return parseDeployment(JSON.parse(await readFile(FILE_PATH, "utf-8")))
	} catch {
		return null
	}
}

/** Stores the addresses of a deployment for the web application. */
export const writeDeployment = async (deployment: Deployment): Promise<void> =>
	writeFile(FILE_PATH, `${JSON.stringify(deployment, null, "\t")}\n`)
