import { necropolis } from "../../../src/game/systems/Arena/themes/Necropolis.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"
import { stone, crack, wear } from "./floor.ts"
import { architecture } from "./architecture.ts"
import { fog, souls } from "./atmosphere.ts"
import { establishments } from "./interactives.ts"

export function necropolisArt() {
    const pieces: Record<string, Buffer> = { ...architecture(), wear, ...establishments() }
    for (let i = 0; i < necropolis.stones; i++) pieces[`stone${i}`] = stone(i)
    for (let i = 0; i < 4; i++) pieces[`crack${i}`] = crack(i)
    for (let i = 0; i < ATMOSPHERE_FRAMES; i++) {
        pieces[`dust${i}`] = fog(i)
        pieces[necropolis.river + i] = souls(i)
    }
    return pieces
}
