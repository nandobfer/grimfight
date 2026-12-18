import { svg, repeat } from "../shared/art.ts"
import sharp from "sharp"

const mirror = (body: string) => body + `<g transform="scale(-1 1)">${body}</g>`
const spire = `<path d="M-9 57L-6 18 -8 9 0 0 8 9 6 18 9 57Z" fill="url(#rock)" stroke="#110812" stroke-width="2"/>
<path d="M-6 10L0 2 0 54 -3 44Z" fill="#69423d" opacity=".45"/><path d="M0 6L4 13 0 28 -4 13Z" fill="#220916" stroke="url(#gold)"/><path d="M0 8L2 13 0 22 -2 13Z" fill="#fa5715"/>`
const steps = repeat(
    4,
    (i) =>
        `<path d="M${-47 - 8 * i} ${64 + 6 * i}h${94 + 16 * i}l7 7h${-108 - 16 * i}Z" fill="#1c1018" stroke="#58322a"/><path d="M${-50 - 8 * i} ${69 + 6 * i}h${100 + 16 * i}" stroke="#080609" stroke-width="3"/>`,
)
const throne = svg(
    204,
    92,
    `<g transform="translate(102 1)"><ellipse cy="41" rx="98" ry="48" fill="url(#fire)" opacity=".58"/>${steps}
${mirror(repeat(5, (i) => `<g transform="translate(${12 + i * 10} ${2 + i * 6}) rotate(${-6 - i * 6}) scale(${1 - i * 0.07} 1.15)">${spire}</g>`))}
<path d="M-31 64L-23 22 0 7 23 22 31 64Z" fill="url(#rock)" stroke="url(#gold)" stroke-width="3"/>
<path d="M-16 55L-15 26 0 14 15 26 16 55Z" fill="#4c0c16" stroke="#ae5528"/>
${mirror(`<path d="M0 16L14 27 15 52 10 47 9 29Z" fill="#861b1a"/><path d="M10 52L16 42 34 41 38 66 18 65Z" fill="url(#rock)" stroke="url(#gold)" stroke-width="2"/><g transform="translate(28 35) scale(.58)">${spire}</g><path d="M4 29Q22 27 25 13Q25 29 5 35" fill="url(#gold)"/>`)}
<path d="M-8 26L0 21 8 26 4 36 0 39 -4 36Z" fill="#ba773d"/><path d="M-6 28L-1 31 -5 32M6 28L1 31 5 32" fill="#240712"/>
<path d="M-13 51H13L18 60H-18Z" fill="#9a2416" stroke="#dc8135"/><path d="M-17 61H17V66H-17Z" fill="url(#gold)"/></g>`,
)
const pillar = svg(
    60,
    100,
    `<g transform="translate(30 0)"><ellipse cy="53" rx="30" ry="48" fill="url(#fire)" opacity=".4"/><path d="M-17 18H17L21 85H-21Z" fill="url(#rock)" stroke="#100912" stroke-width="3"/>
${repeat(5, (i) => `<path d="M${(i - 2) * 6} 18l${i - 2} 59" stroke="#08060d" stroke-width="3"/>`)}
${[4, 73].map((y) => `<g transform="translate(0 ${y})"><path d="M-19 0H19L26 8 20 20H-20L-26 8Z" fill="url(#rock)" stroke="#130a12" stroke-width="3"/><path d="M-23 8L0 14 23 8M-18 2H18" fill="none" stroke="url(#gold)" stroke-width="2"/></g>`).join("")}<g transform="translate(0 10) scale(1.3 1)">${spire}</g></g>`,
)
const chain = svg(
    110,
    44,
    repeat(
        16,
        (i) =>
            `<ellipse cx="${6 + i * 6.5}" cy="${6 + 30 * Math.sin((i * Math.PI) / 15)}" rx="5.8" ry="${i % 2 ? 2 : 3.6}" transform="rotate(${43 * Math.cos((i * Math.PI) / 15)} ${6 + i * 6.5} ${6 + 30 * Math.sin((i * Math.PI) / 15)})" fill="none" stroke="url(#gold)" stroke-width="2.1"/>`,
    ),
)
const lava = (frame: number) =>
    svg(
        26,
        96,
        `<path fill="#630f0a" d="M2 0H24V96H2Z"/>` +
            repeat(7, (j) => {
                const edge = (sign: number) =>
                    repeat(49, (k) => {
                        // Adjacent tiles can be paused on different frames. Ease the waves
                        // into the same straight cross-section at both ends of every band.
                        const t = Math.max(0, Math.min(1, (Math.min(k, 48 - k) - 1) / 4))
                        const wave = 2 * Math.sin(k * 1.7 + j * 0.3) + 1.5 * Math.cos(k * 0.5 + sign + (frame * Math.PI) / 8)
                        const width = 10 - j * 1.4 + t * t * (3 - 2 * t) * wave
                        return `${13 + sign * width},${2 * (sign === 1 ? k : 48 - k)} `
                    })
                return `<polygon points="${edge(1) + edge(-1)}" fill="${["#a81704", "#db2802", "#f23b04", "#fc5306", "#ff7311", "#ff9622", "#ffbd36"][j]}"/>`
            }) +
            repeat(
                20,
                (i) =>
                    `<path transform="translate(${i % 2 ? 3 : 21} ${8 + i * 4}) scale(${i % 2 ? 1 : -1} 1)" d="M-3 -6L${3 + (i % 6)} -2 2 5 -3 7Z" fill="#251018" stroke="#60170d"/>`,
            ),
    )

export async function palace(base: Record<string, Buffer>) {
    const pieces: Record<string, Buffer> = { throne, pillar, chain, wear: base.wear }
    for (let i = 0; i < 16; i++) pieces["lava" + i] = lava(i)
    for (const [key, data] of Object.entries(base)) {
        if (key === "wear") continue
        const floor = key.startsWith("stone")
        const { data: raw, info } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        for (let i = 0; i < raw.length; i += 4) {
            const v = raw[i + 1],
                grain = Math.sin(i * 173.7) * Math.cos(i * 17.5)
            raw[i] = Math.max(0, Math.min(255, v * 1.21 + grain * 5))
            raw[i + 1] = Math.max(0, v * 0.79 + grain * 4)
            raw[i + 2] = Math.max(0, v * 0.92 + grain * 6)
        }
        const n = Number(key.slice(5))
        const overlay = floor
            ? `<path d="M1 13L11 2 52 2 62 12 62 50 52 62 11 62 2 51Z" fill="none" stroke="#190e16" stroke-width="2"/><path d="M3 14L12 4H51L61 13" stroke="#864338" opacity=".45" fill="none"/><g transform="rotate(${(n % 4) * 90} 32 32)"><path d="M1 12L13 16 ${10 + (n % 9)} 22 22 24 28 ${22 + (n % 13)}M15 21L12 28 16 31" fill="none" stroke="#140b11" stroke-width="1.7"/><path d="M1 12L13 16 ${10 + (n % 9)} 22 22 24" fill="none" stroke="#cd4211" opacity="${n % 3 ? 0.19 : 0.68}"/></g>`
            : `<g transform="rotate(${key.startsWith("s") ? 180 : key.startsWith("w") ? -90 : key.startsWith("e") ? 90 : 0} 32 32)">
 ${repeat(3, (j) => `<g transform="translate(0 ${j * 20})"><path d="M-1 3L9 1H54L65 4V18L49 21H6L-1 17Z" fill="url(#rock)" opacity=".56" stroke="#09040c" stroke-width="2"/><path d="M1 4L11 2 54 2 63 5 48 7 12 6Z" fill="#703734" opacity=".44"/><path d="M11 7L53 7 44 17H18Z" fill="#090512" opacity=".45"/></g>`)}
 <path d="M0 41H64M0 44H64M0 59H64" stroke="#823b22" stroke-width=".8"/>
 <path d="M19 42L32 23 45 42 32 59Z" fill="url(#rock)" stroke="#0b040a" stroke-width="2"/><path d="M25 42L32 31 39 42 32 52Z" fill="#210e11" stroke="url(#gold)"/><path d="M30 42L32 36 34 42 32 48Z" fill="#eb4e15"/></g>`
        pieces[key] = await sharp(raw, { raw: info })
            .resize(128, 128)
            .composite([{ input: svg(64, 64, overlay) }])
            .png()
            .toBuffer()
    }
    return pieces
}
