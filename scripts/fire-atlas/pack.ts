/** Shelf packing for atlas pages. Pure: sizes in, positions out. */

export interface PackItem {
    id: string
    width: number
    height: number
}

export interface Placement extends PackItem {
    x: number
    y: number
}

export interface PackedPage {
    width: number
    height: number
    placements: Placement[]
}

export interface PackOptions {
    /** Transparent gap kept between rectangles and around the page edges. */
    padding: number
    /** Largest width/height a page may have. */
    maxSize: number
}

/** Tallest first, then widest, then id: a stable order for shelf packing. */
function packingOrder(items: readonly PackItem[]): PackItem[] {
    return [...items].sort((a, b) => b.height - a.height || b.width - a.width || a.id.localeCompare(b.id))
}

/** Packs in rows (shelves) no wider than `maxWidth`. The page is cropped to the used extents. */
export function packShelves(items: readonly PackItem[], maxWidth: number, padding: number): PackedPage {
    const placements: Placement[] = []
    let x = padding
    let y = padding
    let shelfHeight = 0
    let usedWidth = 0

    for (const item of packingOrder(items)) {
        if (item.width + padding * 2 > maxWidth) throw new Error(`Frame "${item.id}" (${item.width}px) does not fit a ${maxWidth}px wide page`)

        if (x + item.width + padding > maxWidth) {
            y += shelfHeight + padding
            x = padding
            shelfHeight = 0
        }

        placements.push({ ...item, x, y })
        x += item.width + padding
        usedWidth = Math.max(usedWidth, x)
        shelfHeight = Math.max(shelfHeight, item.height)
    }

    return { width: Math.max(usedWidth, 1), height: Math.max(y + shelfHeight + padding, 1), placements }
}

/**
 * Tries every page width allowed by `maxSize` and keeps the page with the smallest
 * total area (empty space included); ties prefer the squarer page.
 */
export function packAtlas(items: readonly PackItem[], options: PackOptions): PackedPage {
    if (items.length === 0) throw new Error("Nothing to pack")

    const minWidth = Math.max(...items.map((item) => item.width)) + options.padding * 2
    let best: PackedPage | undefined

    for (let width = minWidth; width <= options.maxSize; width++) {
        const page = packShelves(items, width, options.padding)
        if (page.width > options.maxSize || page.height > options.maxSize) continue

        if (!best) {
            best = page
            continue
        }
        const area = page.width * page.height
        const bestArea = best.width * best.height
        const squareness = Math.abs(page.width - page.height)
        const bestSquareness = Math.abs(best.width - best.height)
        if (area < bestArea || (area === bestArea && squareness < bestSquareness)) best = page
    }

    if (!best) throw new Error(`Frames do not fit a ${options.maxSize}x${options.maxSize} page`)
    return best
}

function overlaps(a: Placement, b: Placement, padding: number): boolean {
    return a.x < b.x + b.width + padding && b.x < a.x + a.width + padding && a.y < b.y + b.height + padding && b.y < a.y + a.height + padding
}

/** Problems in a packed page: rectangles outside the page or closer than `padding` to each other. */
export function packingProblems(page: PackedPage, padding: number): string[] {
    const problems: string[] = []
    page.placements.forEach((placement, index) => {
        if (placement.x < 0 || placement.y < 0 || placement.x + placement.width > page.width || placement.y + placement.height > page.height) {
            problems.push(`"${placement.id}" is outside the page`)
        }
        for (const other of page.placements.slice(index + 1)) {
            if (overlaps(placement, other, padding)) problems.push(`"${placement.id}" and "${other.id}" overlap`)
        }
    })
    return problems
}
