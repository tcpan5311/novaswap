import { useMemo } from "react"
import { createPoolIds, getPoolKey, getTokenAddresses } from "../blockchain/models"
import type { Pool } from "../blockchain/models"
import { selectDeployment, selectPools } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"

/** Returns all pools of the tokens that can be traded, or null as long as one of them is unknown. */
export const useKnownPools = (): Pool[] | null =>
{
	const deployment = useAppSelector(selectDeployment)
	const pools = useAppSelector(selectPools)

	return useMemo(() =>
	{
		if (deployment === null) return null
		const keys = createPoolIds(getTokenAddresses(deployment)).map(getPoolKey)

		return keys.every((key) => key in pools) ? keys.map((key) => pools[key]) : null
	}, [deployment, pools])
}
