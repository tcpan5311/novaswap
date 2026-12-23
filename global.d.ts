import type { WalletAnnouncement, WalletProvider } from "./src/app/blockchain/wallet"

declare global {
	interface Window {
		ethereum: WalletProvider | null
	}

	interface WindowEventMap {
		"eip6963:announceProvider": CustomEvent<WalletAnnouncement>
	}
}

declare module "primereact/scrollpanel" {
	interface ScrollPanel {
		refresh: () => void
	}
}
