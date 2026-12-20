import type { PlaceRect } from '../../systems/Arena/ArenaPreparationLayout'

export type StoreOfferHighlight = 'none' | 'owned' | 'merge'

export function offerHighlight(name: string, sold: boolean, wouldLevelUp: boolean,
    board: readonly { name: string }[], bench: readonly { name: string }[]): StoreOfferHighlight {
    if (sold) return 'none'
    if (wouldLevelUp) return 'merge'
    return board.some(u => u.name === name) || bench.some(u => u.name === name) ? 'owned' : 'none'
}

/** Local to the feet. Reserve the outer stroke and keep the light above the inscriptions. */
export function highlightGeometry(rect: PlaceRect) {
    const width = Math.min(rect.w - 6, Math.max(34, rect.size * 1.24, rect.shadow * 1.12))
    const height = Math.min(rect.h, rect.foot - rect.y - 1, Math.max(18, rect.size * 0.86))
    return { width, height, ringHeight: Math.min(10, height * 0.35), gem: Math.min(5, height * 0.155) }
}
