import type { UnknownAction } from "@reduxjs/toolkit"
import { IconTagPlus } from "@tabler/icons-react"
import { Card } from "primereact/card"
import { useState } from "react"
import type { Dispatch, ReactNode } from "react"
import { createPoolId, getPoolKey, hasPrice } from "../../blockchain/models"
import type { Pool, TokenPair } from "../../blockchain/models"
import { feeChosen, startingPriceTyped, tokenChosen } from "../../forms/pair_form"
import type { PairForm, TokenSlot } from "../../forms/pair_form"
import { PRICE_DECIMALS } from "../../math/price_math"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import { ActionButton } from "../shared/action_button"
import { DecimalInput } from "../shared/decimal_input"
import { LinkButton } from "../shared/link_button"
import { SectionHeading } from "../shared/section_heading"
import { TokenDialog } from "../shared/token_dialog"
import { FeePicker } from "./fee_picker"
import { TokenPicker } from "./token_picker"

interface PairStepProps {
	form: PairForm
	pair: TokenPair | null
	pools: Pool[]
	chosenPool: Pool | null
	isReady: boolean
	update: Dispatch<UnknownAction>
	onContinue: () => void
}

/** Returns the words that tell whether the pool of a pair and a fee has been created, which are empty as long as there is no pair. */
const getPoolStatus = (pair: TokenPair | null, fee: number, pools: Pool[]): string =>
{
	if (pair === null) return ""
	const key = getPoolKey(createPoolId(pair, fee))

	return pools.some((pool) => getPoolKey(pool.id) === key && hasPrice(pool)) ? "Created" : "Not created"
}

/** Shows the field for the first price of a pool. */
const StartingPrice = ({ pair, price, onType }: { pair: TokenPair, price: string, onType: (text: string) => void }): ReactNode =>
	<>
		<SectionHeading
			className="mt-[30px]"
			hint={`Set the initial price for this new pool in ${pair.token1.symbol} per ${pair.token0.symbol}. This will anchor all future trades, so choose accurately.`}
			title="Starting Price"
		/>
		<div className="relative mt-5">
			<DecimalInput
				autoFocus={false}
				className={joinClasses(FIELD_FRAME, "h-[60px] pr-[100px] pl-5 text-xl")}
				label="Starting price"
				maxDecimals={PRICE_DECIMALS}
				placeholder="0"
				value={price}
				onLeave={() => null}
				onType={onType}
			/>
			<span aria-hidden="true" className="absolute inset-y-0 right-9 my-auto flex size-7 items-center justify-center rounded-full bg-purple-600 text-white">
				<IconTagPlus size={26} />
			</span>
		</div>
	</>

/** Tells the user that a pool cannot be created twice and offers to add liquidity to it. */
const ExistingPool = ({ address }: { address: string }): ReactNode =>
	<div className="mt-[30px] flex flex-wrap items-center justify-between gap-4 rounded-lg bg-purple-50 p-4">
		<p className="text-sm text-purple-800">This pool has been created already. You can add liquidity to it.</p>
		<LinkButton address={`/positions/create?pool=${address}`} icon={null} label="Create position" look="outlined" />
	</div>

/** Shows the first step, in which the user chooses the tokens, the fee and the price of a new pool. */
export const PairStep = ({ form, pair, pools, chosenPool, isReady, update, onContinue }: PairStepProps): ReactNode =>
{
	const [openSlot, setOpenSlot] = useState<TokenSlot | null>(null)
	const isCreated = chosenPool !== null && hasPrice(chosenPool)

	return (
		<Card>
			<SectionHeading className="" hint="Choose the tokens you want to provide liquidity for." title="Select Pair" />
			<div className="mt-4 flex flex-wrap gap-4">
				<TokenPicker token={form.firstToken} onOpen={() => setOpenSlot("first")} />
				<TokenPicker token={form.secondToken} onOpen={() => setOpenSlot("second")} />
			</div>

			<SectionHeading className="mt-[30px]" hint="The amount earned providing liquidity" title="Fee tier" />
			<FeePicker fee={form.fee} getStatus={(fee) => getPoolStatus(pair, fee, pools)} onChoose={(fee) => update(feeChosen(fee))} />

			{chosenPool !== null && pair !== null && !isCreated && (
				<StartingPrice pair={pair} price={form.startingPrice} onType={(text) => update(startingPriceTyped(text))} />
			)}
			{isCreated && <ExistingPool address={chosenPool.address} />}

			<ActionButton className="mt-[5%]" isEnabled={isReady && !isCreated} label="Continue" onClick={onContinue} />
			<TokenDialog
				isOpen={openSlot !== null}
				onChoose={(token) =>
				{
					if (openSlot !== null) update(tokenChosen({ slot: openSlot, token }))
					setOpenSlot(null)
				}}
				onClose={() => setOpenSlot(null)}
			/>
		</Card>
	)
}
