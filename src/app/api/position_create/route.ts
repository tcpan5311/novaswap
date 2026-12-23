import { NextResponse } from "next/server"
import { readDeployment } from "../../server/deployment_file"

export const dynamic = "force-dynamic"

/** Returns the addresses of the deployed contracts. */
export const GET = async (): Promise<NextResponse> =>
{
	const data = await readDeployment()

	return data === null
		? NextResponse.json({ success: false, error: "No deployment was found. Deploy the contracts with npm run deploy." }, { status: 404 })
		: NextResponse.json({ success: true, data })
}
