import { IconSettings } from "@tabler/icons-react"
import { Button } from "primereact/button"
import { OverlayPanel } from "primereact/overlaypanel"
import { useRef } from "react"
import type { ReactNode, SyntheticEvent } from "react"
import { selectSettings } from "../../redux/blockchain_selectors"
import { settingsChanged } from "../../redux/blockchain_slice"
import { useAppDispatch, useAppSelector } from "../../redux/store"
import type { AppDispatch } from "../../redux/store"
import { joinClasses } from "../../utils/class_names"
import { formatPercent } from "../../utils/formatting"
import {
	DEFAULT_DEADLINE_MINUTES,
	createTradeSettings,
	getDeadlineHint,
	getSlippageHint,
	readDeadline,
	readSlippage,
	saveTradeSettings,
} from "../../utils/trade_settings"
import type { TradeSettings } from "../../utils/trade_settings"
import { SettingField } from "./setting_field"

/** Applies settings at once and keeps them for later visits. */
const applySettings = (settings: TradeSettings, dispatch: AppDispatch): void =>
{
	dispatch(settingsChanged(settings))
	saveTradeSettings(settings)
}

/** Keeps an event from the panel around the settings, which would otherwise ignore the next click beside it instead of closing. */
const keepEvent = (event: SyntheticEvent): void =>
	event.stopPropagation()

/** Shows the settings that limit how far the price may move and how long a transaction may take. */
const SettingsForm = (): ReactNode =>
{
	const dispatch = useAppDispatch()
	const { deadlineMinutes, slippagePercent } = useAppSelector(selectSettings)

	return (
		<div className="flex flex-col gap-4" onClick={keepEvent} onMouseDown={keepEvent}>
			<SettingField
				autoFocus
				appliedText={slippagePercent === null ? "" : String(slippagePercent)}
				explanation="Your transaction is cancelled when the price gets worse by more than this."
				getHint={getSlippageHint}
				label="Max slippage"
				maxDecimals={2}
				placeholder="0.50"
				unit="%"
				onType={(text) => applySettings(createTradeSettings(readSlippage(text), deadlineMinutes), dispatch)}
			>
				<Button
					aria-pressed={slippagePercent === null}
					label="Auto"
					outlined={slippagePercent !== null}
					onClick={() => applySettings(createTradeSettings(null, deadlineMinutes), dispatch)}
				/>
			</SettingField>
			<SettingField
				appliedText={deadlineMinutes === DEFAULT_DEADLINE_MINUTES ? "" : String(deadlineMinutes)}
				autoFocus={false}
				explanation="Your transaction is cancelled when it is confirmed later than this."
				getHint={getDeadlineHint}
				label="Transaction deadline"
				maxDecimals={0}
				placeholder={String(DEFAULT_DEADLINE_MINUTES)}
				unit="minutes"
				onType={(text) => applySettings(createTradeSettings(slippagePercent, readDeadline(text)), dispatch)}
			>
				{null}
			</SettingField>
		</div>
	)
}

/** Shows a button with a panel for the settings of all transactions, next to the slippage when the user has chosen one. */
export const SettingsMenu = ({ panelClassName }: { panelClassName: string }): ReactNode =>
{
	const panel = useRef<OverlayPanel>(null)
	const { slippagePercent } = useAppSelector(selectSettings)

	return (
		<div className="relative ml-auto flex items-center">
			{slippagePercent !== null && <span className="hidden text-sm text-gray-600 sm:inline">{formatPercent(slippagePercent)} slippage</span>}
			<Button
				text
				aria-label="Settings"
				icon={<IconSettings size={24} />}
				onClick={(event) => panel.current && panel.current.toggle(event)}
			/>
			<OverlayPanel
				ref={panel}
				appendTo="self"
				className={joinClasses(
					"top-[calc(100%+11.5px)]! right-0! left-auto! z-1 w-[300px] before:absolute before:-top-[5px] before:size-2.5 before:rotate-45 before:border-t before:border-l before:border-gray-200 before:bg-white",
					panelClassName,
				)}
			>
				<SettingsForm />
			</OverlayPanel>
		</div>
	)
}
