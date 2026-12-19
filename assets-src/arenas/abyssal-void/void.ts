import { abyssalVoid as theme } from "../../../src/game/systems/Arena/themes/AbyssalVoid.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"
import { stone, wear, crack } from "./floor.ts"
import { architecture } from "./architecture.ts"
import { dust, voidCurrent, riftLight } from "./atmosphere.ts"
import { establishments } from "./interactives.ts"

export function abyssalVoidArt() {
    const parts: Record<string, Buffer> = { ...architecture(), ...establishments(), wear }
    for (let i = 0; i < theme.stones; i++) parts[`stone${i}`] = stone(i)
    for (let i = 0; i < 4; i++) parts[`crack${i}`] = crack(i)
    for (let i = 0; i < ATMOSPHERE_FRAMES; i++) {
        parts[`dust${i}`] = dust(i)
        parts[theme.river + i] = voidCurrent(i)
        parts[theme.crownLight + i] = riftLight(i)
    }
    return parts
}
