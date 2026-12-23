"use client"

import { Toast } from "primereact/toast"
import { useEffect, useRef } from "react"
import type { ReactNode } from "react"
import { selectNotice } from "../redux/blockchain_selectors"
import { useAppSelector } from "../redux/store"

const VISIBLE_TIME = 6000

/** Shows the latest message for the user in the corner of the page. */
export const NoticeToast = (): ReactNode =>
{
	const notice = useAppSelector(selectNotice)
	const toast = useRef<Toast>(null)

	useEffect(() =>
	{
		if (notice.text === "" || toast.current === null) return

		toast.current.replace({
			className: notice.severity === "success" ? "border-l-positive" : "border-l-negative",
			life: VISIBLE_TIME,
			severity: notice.severity,
			summary: notice.text,
		})
	}, [notice])

	return <Toast ref={toast} position="bottom-right" />
}
