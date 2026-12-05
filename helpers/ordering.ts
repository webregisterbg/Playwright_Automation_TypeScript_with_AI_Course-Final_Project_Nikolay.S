// Order checks for sorted lists (catalog sorting, newest-first order lists).

export function isAscending(values: number[]): boolean {
	return values.every((value, index) => index === 0 || (values[index - 1] as number) <= value);
}

export function isDescending(values: number[]): boolean {
	return values.every((value, index) => index === 0 || (values[index - 1] as number) >= value);
}
