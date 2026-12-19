import { architecture } from "./architecture.ts"
import { stone, crack, wear } from "./floor.ts"
import { leaves, roots, sunlight } from "./atmosphere.ts"

export function forest() {
    const pieces: Record<string, Buffer> = { ...architecture(), wear }
    for (let i = 0; i < 20; i++) pieces[`stone${i}`] = stone(i)
    for (let i = 0; i < 4; i++) pieces[`crack${i}`] = crack(i)
    for (let i = 0; i < 16; i++) {
        pieces[`dust${i}`] = leaves(i)
        pieces[`rootGlow${i}`] = roots(i)
        pieces[`canopyLight${i}`] = sunlight(i)
    }
    return pieces
}
