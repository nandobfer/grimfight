export type RovingItem = { selected: boolean; disabled: boolean }

/**
 * The single item that takes tabindex=0: the selected one when it is enabled,
 * otherwise the first enabled item. -1 only when every item is disabled.
 */
export function entryIndex(items: readonly RovingItem[]) {
    const selected = items.findIndex((i) => i.selected && !i.disabled)
    return selected >= 0 ? selected : items.findIndex((i) => !i.disabled)
}

/**
 * Next enabled item for a navigation key, skipping disabled ones. Up and down jump a row
 * when the items form a grid of `columns`; otherwise they behave like left and right.
 */
export function nextIndex(items: readonly RovingItem[], from: number, key: string, columns = 1) {
    const enabled = (i: number) => i >= 0 && i < items.length && !items[i].disabled
    const first = items.findIndex((i) => !i.disabled)
    if (first < 0) return -1
    const last = items.length - 1 - [...items].reverse().findIndex((i) => !i.disabled)
    if (key === "Home") return first
    if (key === "End") return last
    const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : key === "ArrowDown" ? columns : key === "ArrowUp" ? -columns : 0
    if (!step) return from
    for (let i = from + step; i >= 0 && i < items.length; i += step) if (enabled(i)) return i
    // A row jump past the edge stays; single steps wrap around.
    if (Math.abs(step) > 1) return from
    return step > 0 ? first : last
}
