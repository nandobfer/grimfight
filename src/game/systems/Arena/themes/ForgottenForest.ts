import type { ArenaTheme } from "../ArenaTheme"

import {interactives} from '../ArenaInteractives.ts'
export const forest = {
    interactives:interactives('#b5f65b'),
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
