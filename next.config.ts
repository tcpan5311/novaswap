import type { NextConfig } from "next"

const nextConfig: NextConfig = {
	agentRules: false,
	experimental: { agentUpgrade: false },

	/** Leads the addresses of earlier versions to the pages that have taken their place. */
	redirects: async () =>
		[
			{ source: "/details", destination: "/positions", permanent: false },
			{ source: "/position_main", destination: "/positions", permanent: false },
			{ source: "/position_main/position_create", destination: "/positions/create", permanent: false },
			{ source: "/position_main/position_details", destination: "/positions/details", permanent: false },
		],
}

export default nextConfig
