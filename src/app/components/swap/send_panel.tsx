import { InputText } from "primereact/inputtext"
import { useState } from "react"
import type { ReactNode } from "react"
import { EMPTY_SEND_FORM, createSendForm, getRecipientObstacle, getSendObstacle, getTransferRequest } from "../../forms/send_form"
import { selectAccount, selectBalances, selectDeployment } from "../../redux/blockchain_selectors"
import { sendTokens } from "../../redux/blockchain_thunks"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import { FIELD_FRAME } from "../../theme/prime_theme"
import { joinClasses } from "../../utils/class_names"
import { writeAmount } from "../../utils/formatting"
import { getBalance } from "../../utils/tokens"
import { ActionButton } from "../shared/action_button"
import { TokenDialog } from "../shared/token_dialog"
import { SwapField } from "./swap_field"

const RECIPIENT_STYLE = { root: { className: joinClasses(FIELD_FRAME, "h-[60px] px-5 text-sm sm:text-base") } }

/** Shows the form for sending tokens to another account. */
export const SendPanel = (): ReactNode =>
{
	const dispatch = useAppDispatch()
	const account = useAppSelector(selectAccount)
	const balances = useAppSelector(selectBalances)
	const deployment = useAppSelector(selectDeployment)
	const [form, setForm] = useState(EMPTY_SEND_FORM)
	const [isChoosing, setIsChoosing] = useState(false)

	const { recipient, text, token } = form
	const balance = getBalance(balances, token)
	const request = getTransferRequest(form)
	const obstacle = getSendObstacle(form, balance, account, deployment)
	const recipientObstacle = getRecipientObstacle(recipient, account, deployment)

	return (
		<>
			<SwapField
				text={text}
				title="Send"
				token={token}
				onMax={() => token && setForm(createSendForm(token, writeAmount(balance, token.decimals), recipient))}
				onOpen={() => setIsChoosing(true)}
				onType={(nextText) => setForm(createSendForm(token, nextText, recipient))}
			/>
			<label className="mt-[5%] mb-[5px] block text-lg leading-[1.2]" htmlFor="recipient">To</label>
			<InputText
				autoComplete="off"
				id="recipient"
				invalid={recipientObstacle !== ""}
				placeholder="Wallet address (0x...)"
				pt={RECIPIENT_STYLE}
				spellCheck={false}
				value={recipient}
				onChange={(event) => setForm(createSendForm(token, text, event.target.value))}
			/>
			{recipientObstacle !== "" && <p className="mt-1.5 text-sm text-negative" role="alert">{recipientObstacle}</p>}
			<ActionButton
				className="mt-[10%]"
				isEnabled={obstacle === ""}
				label={obstacle === "" ? "Send" : obstacle}
				onClick={() => request && dispatch(sendTokens(request)).unwrap().then(() => setForm(createSendForm(token, "", ""))).catch(() => null)}
			/>
			<TokenDialog
				isOpen={isChoosing}
				onChoose={(nextToken) =>
				{
					setForm(createSendForm(nextToken, text, recipient))
					setIsChoosing(false)
				}}
				onClose={() => setIsChoosing(false)}
			/>
		</>
	)
}
