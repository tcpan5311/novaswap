export type Memory<Value> = (owner: object, key: string, load: () => Promise<Value>) => Promise<Value>

/** Creates a memory for answers that never change, where every question of an owner is asked only once unless it fails. */
export const createMemory = <Value>(): Memory<Value> =>
{
	const answersOfOwners = new WeakMap<object, Map<string, Promise<Value>>>()

	return (owner, key, load) =>
	{
		const known = answersOfOwners.get(owner)
		const answers = known ? known : new Map<string, Promise<Value>>()
		answersOfOwners.set(owner, answers)

		const knownAnswer = answers.get(key)
		if (knownAnswer) return knownAnswer

		const answer = load()
		answers.set(key, answer)
		answer.catch(() => answers.delete(key))

		return answer
	}
}
