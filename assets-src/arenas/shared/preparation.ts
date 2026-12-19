// pnpm exec node assets-src/arenas/shared/preparation.ts
import sharp from "sharp"
import { mkdir } from "node:fs/promises"
await mkdir("public/assets/ui", { recursive: true })
import { repeat, svg } from "./art.ts"
const brass = `<path fill="url(#gold)" stroke="#180f18" d="M0 5L6 0H154L160 5V51L154 56H6L0 51Z"/>`
const rivets = repeat(
    4,
    (i) =>
        `<g transform="translate(${i % 2 ? 152 : 8} ${i < 2 ? 9 : 47})"><circle r="3.6" fill="#160e16"/><circle cy="-.6" r="2.7" fill="url(#gold)"/><circle cy="-1.8" r="1" fill="#ffdc8a"/></g>`,
)
const pieces = {
    counter: svg(
        160,
        56,
        `${brass}<path fill="url(#rock)" d="M2 6L8 2H152L158 6V50L152 54H8L2 50Z"/><path fill="#301b1b" d="M12 3H148V53H12Z"/>${repeat(5, (i) => `<path fill="${["#70402b", "#573125", "#3a201d", "#351e1e", "#301919"][i]}" stroke="#1b0e15" d="M12 ${3 + i * 10}h136v10H12Z"/>`)}${repeat(70, (i) => `<path d="M${14 + ((i * 67) % 109)} ${4 + ((i * 17) % 48)}q9 ${(i % 3) - 1} ${6 + (i % 19)} 0" fill="none" stroke="${i % 2 ? "#160b11" : "#bb7240"}" opacity=".28" stroke-width=".7"/>`)}<path fill="url(#gold)" d="M1 17H159V21H1ZM1 50H159V54H1Z"/><path stroke="#efa753" d="M1 17H159M2 50H158"/>${rivets}`,
    ),
    emblem: svg(
        160,
        56,
        `${brass}<path fill="url(#rock)" stroke="#febd68" d="M3 7L11 3H149L157 7V49L149 53H11L3 49Z"/><path fill="#21141e" stroke="#95542e" d="M6 28L19 7H141L154 28L141 49H19Z"/><ellipse cx="80" cy="27" rx="72" ry="24" fill="url(#fire)" opacity=".42"/>${rivets}`,
    ),
    blades: svg(
        36,
        36,
        repeat(
            2,
            (i) =>
                `<g transform="translate(${i * 36} 0) scale(${i ? -1 : 1} 1)"><path stroke="#210f18" stroke-width="4" d="M4 32L16 20"/><path stroke="#fda745" stroke-width="2" d="M4 32L16 20M6 19L17 30"/><path fill="#fff8cd" stroke="#321922" d="M11 21L27 4L34 2L32 9L15 25Z"/><path fill="#a99d92" d="M13 23L33 3L31 9L15 24Z"/></g>`,
        ),
    ),
}
for (const [name, data] of Object.entries(pieces)) await sharp(data).png().toFile(`public/assets/ui/${name}.png`)
