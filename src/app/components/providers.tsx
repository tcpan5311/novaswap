"use client"

import { PrimeReactProvider } from "primereact/api"
import type { ReactNode } from "react"
import { Provider } from "react-redux"
import { store } from "../redux/store"
import { PRIME_THEME } from "../theme/prime_theme"
import { NoticeToast } from "./notice_toast"
import { TransactionOverlay } from "./transaction_overlay"

const SERVER_STATE = store.getState()
const PRIME_SETTINGS = {
	unstyled: true,
	pt: PRIME_THEME,
	ptOptions: { mergeSections: true, mergeProps: false },
}

/** Provides the state of the application, the look of its components and the overlays that all pages share. */
export const Providers = ({ children }: Readonly<{ children: ReactNode }>): ReactNode =>
	<Provider serverState={SERVER_STATE} store={store}>
		<PrimeReactProvider value={PRIME_SETTINGS}>
			{children}
			<TransactionOverlay />
			<NoticeToast />
		</PrimeReactProvider>
	</Provider>
