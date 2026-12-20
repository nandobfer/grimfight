import sharp from "sharp"
import { svg, repeat } from "../shared/art.ts"

// Veins and grit are functions of the piece index, independent of the room seed.
export async function basalt(width: number, height: number, seed: number, body: string) {
    const texture = repeat(220, (i) => {
        const x = 50 + 49 * Math.cos(i * 31 + seed),
            y = 50 + 49 * Math.sin(i * 73 + seed * 4)
        return `<path d="M${x} ${y}l${1 + (i % 4)} -1" stroke="${i % 3 ? "#040407" : "#99a3a9"}" opacity=".055" stroke-width=".55"/>`
    })
    const source = svg(
        100,
        100,
        `<defs>
        <linearGradient id="slate" x2=".24" y2="1"><stop stop-color="#292b30"/><stop offset=".55" stop-color="#1f2227"/><stop offset="1" stop-color="#15171e"/></linearGradient>
        <linearGradient id="course" x2="0" y2="1"><stop stop-color="#333439"/><stop offset=".18" stop-color="#1d1c20"/><stop offset=".82" stop-color="#141419"/><stop offset="1" stop-color="#08090d"/></linearGradient>
        </defs><rect width="100" height="100" fill="#090a0e"/>${body}${texture}`,
    )
    return sharp(source).resize(width, height, { fit: "fill" }).png().toBuffer()
}
