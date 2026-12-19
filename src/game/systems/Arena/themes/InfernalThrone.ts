import type { ArenaTheme } from "../ArenaTheme"
import {interactives} from '../ArenaInteractives.ts'
export const palace = {
    interactives:interactives('#ff681a'),
    id: "infernal-throne",
    label: "Trono Infernal",
    stones: 20,
    crown: "throne",
    column: "pillar",
    garland: "chain",
    river: "lava",
} as const satisfies ArenaTheme
