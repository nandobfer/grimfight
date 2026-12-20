export const fogSize = 32
// Bit 0: first contribution this frame. Bit 1: new discovery.
export function mergeSurface(k: number, src: Int32Array, view: Int32Array, memory?: Int32Array) {
    let before = 0,
        seen = 0,
        added = 0
    for (let i = k * fogSize; i < (k + 1) * fogSize; i++) {
        before |= view[i]
        seen |= src[i]
        view[i] |= src[i]
        if (memory) {
            added |= src[i] & ~memory[i]
            memory[i] |= src[i]
        }
    }
    return (!before && seen ? 1 : 0) | (added ? 2 : 0)
}
export function validSurface(row: unknown, count: number): row is number[] {
    return (
        Array.isArray(row) &&
        row.length === 1 + fogSize * 2 &&
        Number.isInteger(row[0]) &&
        row[0] >= 0 &&
        row[0] < count &&
        Array.from(row).every((n) => Number.isInteger(n) && (n | 0) === n) &&
        row.slice(1).some(Boolean)
    )
}
