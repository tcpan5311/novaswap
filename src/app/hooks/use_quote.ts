import { useEffect, useState } from "react"
import type { Pool, Quote } from "../blockchain/models"
import type { SwapRequest } from "../blockchain/swaps"
import { requestQuote } from "../redux/blockchain_thunks"
import { useAppDispatch } from "../redux/store"

const TYPING_PAUSE = 150

interface QuoteAnswer {
	request: SwapRequest | null
	pools: Pool[]
	quote: Quote | null
}

export interface QuoteState {
	quote: Quote | null
	isCurrent: boolean
}

/** Creates the answer to a price request. */
const createQuoteAnswer = (request: SwapRequest | null, pools: Pool[], quote: Quote | null): QuoteAnswer =>
	({ request, pools, quote })

/** Creates the state of a quote, which is not current while a newer answer is on its way. */
const createQuoteState = (quote: Quote | null, isCurrent: boolean): QuoteState =>
	({ quote, isCurrent })

/** Tells whether two requests differ in nothing but their amount. */
const isSimilar = (request: SwapRequest, other: SwapRequest | null): boolean =>
	other !== null && request.sellToken === other.sellToken && request.buyToken === other.buyToken && request.side === other.side

/** Keeps the best quote for a request up to date and ignores answers that arrive too late. */
export const useQuote = (request: SwapRequest | null, pools: Pool[] | null): QuoteState =>
{
	const dispatch = useAppDispatch()
	const [answer, setAnswer] = useState(() => createQuoteAnswer(null, [], null))

	useEffect(() =>
	{
		if (request === null || pools === null) return () => null

		const cancellation = new AbortController()
		const timer = setTimeout(async () =>
		{
			const quote = await dispatch(requestQuote({ request, pools })).unwrap().catch(() => null)
			if (!cancellation.signal.aborted) setAnswer(createQuoteAnswer(request, pools, quote))
		}, TYPING_PAUSE)

		return () =>
		{
			clearTimeout(timer)
			cancellation.abort()
		}
	}, [dispatch, pools, request])

	if (request === null || !isSimilar(request, answer.request)) return createQuoteState(null, request === null)

	return createQuoteState(answer.quote, answer.request === request && answer.pools === pools)
}
