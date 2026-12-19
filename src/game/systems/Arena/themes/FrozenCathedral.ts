import type { ArenaTheme } from "../ArenaTheme"

export const cathedral = {
    id: "frozen-cathedral",
    label: "Catedral Congelada",
    stones: 20,
    crown: "roseWindow",
    crownLight: "rays",
    column: "buttress",
    garland: "frostCornice",
    river: "crystal",
    riverGlow: "#47bbff1c",
} as const satisfies ArenaTheme
