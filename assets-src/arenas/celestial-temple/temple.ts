import { celestialTemple } from "../../../src/game/systems/Arena/themes/CelestialTemple.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"
import { stone, crack, wear } from "./floor.ts"
import { architecture } from "./architecture.ts"
import { dust, clouds, sunbeams } from "./atmosphere.ts"
import { establishments } from "./interactives.ts"

export function celestialTempleArt() {
    const pieces: Record<string, Buffer> = { ...architecture(), wear, ...establishments() }
    for (let i = 0; i < celestialTemple.stones; i++) pieces[`stone${i}`] = stone(i)
    for (let i = 0; i < 4; i++) pieces[`crack${i}`] = crack(i)
    for (let i = 0; i < ATMOSPHERE_FRAMES; i++) {
        pieces[`dust${i}`] = dust(i)
        pieces[celestialTemple.river + i] = clouds(i)
        pieces[celestialTemple.crownLight + i] = sunbeams(i)
    }
    return pieces
}
