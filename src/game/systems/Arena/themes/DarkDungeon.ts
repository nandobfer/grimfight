import type { ArenaTheme } from "../ArenaTheme"
import {interactives} from '../ArenaInteractives.ts'
export const dungeon = { id: "dark-dungeon", label: "Masmorra", stones: 20,interactives:interactives('#ffbf56') } as const satisfies ArenaTheme
