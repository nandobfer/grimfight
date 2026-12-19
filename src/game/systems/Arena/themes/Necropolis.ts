import type { ArenaTheme } from "../ArenaTheme"
import { interactives } from "../ArenaInteractives.ts"

const pieces = interactives("#69ffc5")
export const necropolis = {
    id: "necropolis",
    label: "Necrópole",
    stones: 20,
    crown: "mausoleum",
    column: "ossuary",
    garland: "fetters",
    river: "souls",
    riverBed: "soulNiche",
    riverGlow: "#42f9ad21",
    interactives: {
        shop: { ...pieces.shop, labelY: 8 },
        tavern: { ...pieces.tavern, labelY: 8 },
        chest: { ...pieces.chest, mouth: { x: 36, y: 39 }, badge: { x: 60, y: 60 } },
    },
} as const satisfies ArenaTheme
