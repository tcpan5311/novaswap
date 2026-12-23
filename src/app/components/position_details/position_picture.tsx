import { Image } from "primereact/image"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import type { Position } from "../../blockchain/models"
import { requestPositionImage } from "../../redux/blockchain_thunks"
import { useAppDispatch } from "../../redux/store"

/** Shows the picture that the position manager draws for a position. */
export const PositionPicture = ({ position }: { position: Position }): ReactNode =>
{
	const dispatch = useAppDispatch()
	const [source, setSource] = useState("")

	useEffect(() =>
	{
		dispatch(requestPositionImage(position)).unwrap().then(setSource).catch(() => null)
	}, [dispatch, position])

	return source === "" ? null : <Image alt="Picture of the position" className="flex h-full justify-center" imageClassName="h-full" src={source} />
}
