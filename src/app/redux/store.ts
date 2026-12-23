import { configureStore, isPlain } from "@reduxjs/toolkit"
import { useDispatch, useSelector } from "react-redux"
import { blockchainReducer } from "./blockchain_slice"

/** Tells whether a value may be kept in the store, which includes the large numbers of token amounts. */
const isStorable = (value: unknown): boolean =>
	typeof value === "bigint" || isPlain(value)

/** Writes large numbers as text for the developer tools, which cannot show them otherwise. */
const writeLargeNumbers = (_: string, value: unknown): unknown =>
	typeof value === "bigint" ? value.toString() : value

export const store = configureStore({
	reducer: { blockchain: blockchainReducer },

	/** Checks that only plain values end up in the store. */
	middleware: (getDefaultMiddleware) =>
		getDefaultMiddleware({ serializableCheck: { isSerializable: isStorable } }),
	devTools: { serialize: { replacer: writeLargeNumbers } },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
