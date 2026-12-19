import type { ArenaTheme } from "../ArenaTheme"
import { interactives } from "../ArenaInteractives.ts"

const pieces = interactives("#9bfaff")
export const abyssalVoid = {
    id: "abyssal-void",
    label: "Vazio Abissal",
    stones: 20,
    crown: "shatteredRing",
    crownLight: "riftLight",
    column: "floatingMonolith",
    garland: "orbitingShards",
    river: "voidCurrent",
    riverBed: "starfield",
    riverGlow: "#872aff28",
    interactives: {
        shop: { ...pieces.shop, labelY: 8 },
        tavern: { ...pieces.tavern, labelY: 8 },
        chest: { ...pieces.chest, mouth: { x: 37, y: 37 }, badge: { x: 62, y: 62 } },
    },
} as const satisfies ArenaTheme
