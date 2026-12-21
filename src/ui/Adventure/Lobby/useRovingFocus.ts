import { useRef, type KeyboardEvent } from "react"
import { entryIndex, nextIndex, type RovingItem } from "./rovingFocus"

const keys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"])

/** Columns of a CSS grid, read from the rendered items that share the first row. */
function columnsOf(nodes: (HTMLElement | null)[]) {
    const first = nodes.find(Boolean)
    if (!first) return 1
    return Math.max(1, nodes.filter((n) => n && n.offsetTop === first.offsetTop).length)
}

/** Roving tabindex for a group: one entry point, arrows move the focus between enabled items. */
export function useRovingFocus(items: readonly RovingItem[], grid = false) {
    const nodes = useRef<(HTMLElement | null)[]>([])
    const entry = entryIndex(items)
    return (index: number) => ({
        tabIndex: index === entry ? 0 : -1,
        ref: (node: HTMLElement | null) => {
            nodes.current[index] = node
        },
        onKeyDown: (e: KeyboardEvent) => {
            if (!keys.has(e.key)) return
            const list = nodes.current.slice(0, items.length)
            const target = nextIndex(items, index, e.key, grid ? columnsOf(list) : 1)
            if (target < 0 || target === index) return
            e.preventDefault()
            list[target]?.focus()
        },
    })
}
