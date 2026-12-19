import { dragonsLair as theme } from "../../../src/game/systems/Arena/themes/DragonsLair.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"
import { stone, wear, crack } from "./floor.ts"
import { architecture } from "./architecture.ts"
import { dust, gleam } from "./atmosphere.ts"
import { establishments } from "./interactives.ts"

export function combine(...groups: Record<string, Buffer>[]) {
    const pieces: Record<string, Buffer> = {}
    for (const group of groups)
        for (const [key, value] of Object.entries(group)) {
            if (Object.hasOwn(pieces, key)) throw Error(`Peça duplicada: ${key}`)
            pieces[key] = value
        }
    return pieces
}
export function dragonsLairArt() {
    const sequence = (name: string, n: number, draw: (i: number) => Buffer) =>
        Object.fromEntries(Array.from({ length: n }, (_, i) => [name + i, draw(i)]))
    return combine(
        architecture(),
        establishments(),
        { wear },
        sequence("stone", theme.stones, stone),
        sequence("crack", 4, crack),
        sequence("dust", ATMOSPHERE_FRAMES, dust),
        sequence(theme.river, ATMOSPHERE_FRAMES, gleam),
    )
}
