import type { ArenaTheme } from "../ArenaTheme"

export const forest = {
    id: "forgotten-forest",
    label: "Floresta Esquecida",
    stones: 20,
    crown: "forestArch",
    crownLight: "canopyLight",
    column: "rootedColumn",
    garland: "hangingVines",
    river: "rootGlow",
    riverGlow: "#b6cf491a",
} as const satisfies ArenaTheme
