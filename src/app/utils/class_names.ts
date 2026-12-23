/** Joins the classes of an element and leaves out the empty ones. */
export const joinClasses = (...classes: string[]): string =>
	classes.filter((name) => name !== "").join(" ")
