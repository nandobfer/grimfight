import { dungeon } from "./themes/DarkDungeon.ts"
import { palace } from "./themes/InfernalThrone.ts"
import type { ArenaTheme } from "./ArenaTheme"
import { cathedral } from "./themes/FrozenCathedral.ts"
import { forest } from "./themes/ForgottenForest.ts"
import { necropolis } from "./themes/Necropolis.ts"
import { celestialTemple } from "./themes/CelestialTemple.ts"
import { abyssalVoid } from './themes/AbyssalVoid.ts'
import { dragonsLair } from './themes/DragonsLair.ts'
export const themes = [dungeon, palace, cathedral, forest, necropolis, celestialTemple, abyssalVoid, dragonsLair]
export type ArenaThemeId = (typeof themes)[number]["id"]
export interface ArenaAppearance {
    readonly theme: ArenaThemeId
    readonly seed: number
}
export const initialAppearance: ArenaAppearance = { theme: dungeon.id, seed: 42 }
export function resolveTheme({ theme, seed }: ArenaAppearance): ArenaTheme {
    const entry = themes.find((t) => t.id === theme)
    if (!entry) throw Error("Tema desconhecido.")
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error("Use uma seed inteira de 0 a 4294967295.")
    return entry
}
