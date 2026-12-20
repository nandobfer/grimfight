import sharp from "sharp"
import { svg, repeat } from "../shared/art.ts"

export const doorBars = [3, 20, 41, 56]
function door(gate: boolean, phase: number) {
    const w = gate ? 192 : 128,
        h = w / 2,
        gold = gate ? "#f2b753" : "#c39765"
    const leaf = `<rect width="${h}" height="64" fill="#100b0c"/>
    ${repeat(h / 8, (i) => `<rect x="${8 * i}" y="5" width="7" height="53" fill="url(#wood)"/><path d="M${8 * i + 2} 13l1 13 -1 20" stroke="#38221b" opacity=".65"/>`)}
    ${doorBars.map((y) => `<rect y="${y}" width="${h}" height="6" fill="url(#iron)" stroke="#130f10"/>${repeat(h / 16, (i) => `<circle cx="${i * 16 + 8}" cy="${y + 2}" r="1.3" fill="${gold}"/>`)}`).join("")}
    <path d="M${h - 5} 3v58" stroke="#151218" stroke-width="9"/><path d="M${h - 6} 4v56" stroke="${gold}" stroke-width="2"/>
    ${gate ? `<path d="M10 8L${h - 12} 55M10 55L${h - 12} 8" stroke="#ad7838" stroke-width="4"/><path d="M${h - 24} 32l24-25v50Z" fill="#381b1e" stroke="${gold}" stroke-width="3"/>` : ""}
    <circle cx="${h - 15}" cy="33" r="5" stroke="${gold}" stroke-width="2" fill="#161114"/>`
    return svg(
        w,
        64,
        `<defs><linearGradient id="wood" x2="0" y2="1"><stop stop-color="#271515"/><stop offset=".45" stop-color="${gate ? "#9a3730" : "#915335"}"/><stop offset="1" stop-color="#140d10"/></linearGradient><linearGradient id="iron" x2="0" y2="1"><stop stop-color="#ada18a"/><stop offset=".35" stop-color="#474449"/><stop offset="1" stop-color="#201f26"/></linearGradient></defs>
    <path d="M0 6H${w}M0 58H${w}" stroke="#100c0f" stroke-width="3" opacity=".65"/>
    ${[false, true].map((m) => `<g transform="${m ? `translate(${w} 0) scale(-1 1)` : ""}"><g transform="translate(${(-phase * h) / 5} 0)">${leaf}</g><rect y="1" width="8" height="62" fill="url(#iron)" stroke="#0f0c12"/><path d="M1 8h7M1 54h7" stroke="${gold}" stroke-width="4"/></g>`).join("")}`,
    )
}

export async function adventureArt(base: Record<string, Buffer>) {
    const pieces: Record<string, Buffer> = {}
    const add = (key: string, data: Buffer) => {
        if (pieces[key]) throw Error(key)
        pieces[key] = data
    }
    for (const gate of [false, true])
        for (let i = 0; i <= 5; i++) {
            const frame = door(gate, i),
                name = (gate ? "gate" : "door") + i
            add(name, frame)
            add(name + "v", await sharp(frame).rotate(90).png().toBuffer())
        }
    // Each exposed side gets its own stone coping, including concave junctions.
    for (let mask = 1; mask < 16; mask++) {
        const sides = ["s", "w", "n", "e"].map((side, i) => ({ side, i })).filter(({ i }) => mask & (1 << i))
        const layers = await Promise.all(
            sides.map(async ({ side, i }) => ({
                input: await sharp(base[side + (mask % 4)])
                    .resize(i % 2 ? 36 : 128, i % 2 ? 128 : 36, { fit: "fill" })
                    .png()
                    .toBuffer(),
                left: i === 1 ? 92 : 0,
                top: i === 2 ? 92 : 0,
            })),
        )
        const rim = svg(
            64,
            64,
            sides
                .map(
                    ({ i }) =>
                        `<g transform="rotate(${90 * i} 32 32)"><path d="M0 1h64M0 15h64" stroke="#08070b" stroke-width="2"/><path d="M0 4h64M0 13h64" stroke="#8e8174" opacity=".43"/><path d="M32 1v13" stroke="#07060a"/></g>`,
                )
                .join(""),
        )
        add(
            "wall" + mask,
            await sharp(base.nw)
                .resize(128, 128)
                .composite([...layers, { input: rim }])
                .png()
                .toBuffer(),
        )
    }
    const symbols = {
        loja: "M10 24H54M32 14V50M20 50H44M16 24L8 40H24ZM48 24L40 40H56Z",
        tesouro: "M12 25L21 16H43L52 25L32 50ZM12 25H52M22 25L32 50L42 25L32 16Z",
        recrutamento: "M16 14L48 46M16 46L48 14M10 40L22 52M42 52L54 40",
        chefe: "M12 18L24 30L32 12L40 30L52 18L46 44H18ZM18 50H46",
        entrada: "M32 10V54M10 32H54M32 16L40 32L32 48L24 32Z",
    }
    for (const [name, path] of Object.entries(symbols))
        add(
            name,
            svg(
                64,
                64,
                `<circle cx="32" cy="32" r="30" fill="#110e16" stroke="#695342"/><circle cx="32" cy="32" r="27" fill="none" stroke="#846749"/><path d="${path}" stroke="#cca465" stroke-width="2" fill="none"/>`,
            ),
        )
    return pieces
}
