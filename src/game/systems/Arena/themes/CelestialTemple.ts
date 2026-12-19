import type { ArenaTheme } from "../ArenaTheme"
import { interactives } from "../ArenaInteractives.ts"

const pieces = interactives("#ffd77a")
export const celestialTemple = {
    interactives: {
        shop: { ...pieces.shop, labelY: 8 },
        tavern: { ...pieces.tavern, labelY: 8 },
        chest: { ...pieces.chest, mouth: { x: 37, y: 37 }, badge: { x: 62, y: 67 } },
    },
    id: "celestial-temple",
    label: "Templo Celestial",
    stones: 20,
    crown: "sunDisc",
    crownLight: "sunbeams",
    column: "marbleColumn",
    garland: "blueDrape",
    river: "clouds",
    riverBed: "skyGallery",
    riverGlow: "#bfe8ff26",
} as const satisfies ArenaTheme
