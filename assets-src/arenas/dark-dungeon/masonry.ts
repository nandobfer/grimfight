import { basalt } from "./materials.ts"

const block = (x: number, y: number, w: number, h: number) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="url(#course)" stroke="#08090c" stroke-width="1.7"/>`
export function wall(key: string, w: number, h: number, seed: number) {
    const joint = 32 + (seed % 37)
    const corner = /^[ns][ew]$/.test(key)
    const turn = corner ? ["nw", "ne", "se", "sw"].indexOf(key) : "nesw".indexOf(key[0])
    const courses =
        block(0, 0, 100, 34) +
        block(0, 34, joint, 23) +
        block(joint, 34, 100 - joint, 23) +
        block(0, 58, 100, 13) +
        block(0, 72, 62, 19) +
        block(62, 72, 38, 19)
    const pier =
        block(0, 0, 100, 100) +
        block(8, 8, 84, 84) +
        block(16, 16, 68, 68) +
        `<path d="M18 18L82 82M82 18L18 82" stroke="#101016" stroke-width="4"/>` +
        block(31, 31, 38, 38)
    return basalt(w, h, seed, `<g transform="rotate(${turn * 90} 50 50)">${corner ? pier : courses}</g>`)
}
