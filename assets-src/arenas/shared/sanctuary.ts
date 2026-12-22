import sharp from "sharp"
import { svg, repeat } from "../shared/art.ts"

export async function sanctuary(base: Record<string, Buffer>, ice: boolean, style?: {light:string; shadow:string; mid:string; motif:string; grille?:boolean; doorLeaf?:(width:number, phase:number)=>string}) {
    const light = style?.light ?? (ice ? "#bffaff" : "#ccdf72"),
        shadow = style?.shadow ?? (ice ? "#102039" : "#15221b"),
        mid = style?.mid ?? (ice ? "#437fc0" : "#736139")
    const motif = style?.motif ?? (ice
        ? `<path d="M0 -27L9 -4 0 24 -10 -3Z" fill="#4798cb" stroke="#c7ffff"/><path d="M0 -26L-1 9 -9 -3Z" fill="white"/><path d="M0 23L9 -4 1 0Z" fill="#224476"/>`
        : `<path d="M-13 24Q10 0 -9 -26M-3 10Q-4 -1 15 -20" fill="none" stroke="#37251f" stroke-width="7"/><path d="M-12 24Q11 0 -8 -26" stroke="#b18c50" stroke-width="2" fill="none"/>${repeat(5, (i) => `<path transform="translate(0 ${i * 8 - 16}) scale(${i % 2 ? 1 : -1} 1)" d="M0 0Q4 -13 15 -9Q12 2 0 0" fill="#477038" stroke="#97b958"/>`)}`
    )
    function door(gate: boolean, phase: number) {
        const h = gate ? 96 : 64
        const leaf = `<rect width="${h}" height="64" fill="${shadow}" opacity="${style?.grille?.55:1}"/>${repeat(h / 16, (i) => `<path d="M${i * 16} 58v-42l8 -10 7 10v42Z" fill="${mid}" stroke="${shadow}"/><path d="M${i * 16 + 3} 51V16l5 -7" fill="none" stroke="${light}"/>`)}<path d="M0 6H${h}M0 57H${h}" stroke="#172027" stroke-width="7"/><path d="M0 5H${h}M0 56H${h}" stroke="${light}"/>${repeat(gate ? 3 : 1, (i) => `<g transform="translate(${h - 15 - 28 * i} 32)">${motif}</g>`)}<circle cx="${h - 16}" cy="32" r="5" fill="${shadow}" stroke="${gate ? "#ffbc44" : light}" stroke-width="3"/>`
        return svg(
            h * 2,
            64,
            [false, true]
                .map(
                    (m) =>
                        `<g transform="${m ? `translate(${h * 2} 0) scale(-1 1)` : ""}"><g transform="translate(${(-phase * h) / 5} 0)">${style?.doorLeaf?.(h, phase) ?? leaf}</g><rect x="1" y="1" width="7" height="62" fill="${mid}" stroke="${light}"/></g>`,
                )
                .join(""),
        )
    }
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
                        `<g transform="rotate(${90 * i} 32 32)"><path d="M0 1h64M0 15h64" stroke="#08070b" stroke-width="2"/><path d="M0 4h64M0 13h64" stroke="${light}" opacity=".43"/><path d="M32 1v13" stroke="#07060a"/></g>`,
                )
                .join("") + `<g transform="translate(32 32) scale(${mask === 15 ? 1 : 0.57})">${motif}</g>`,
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
                `<circle cx="32" cy="32" r="30" fill="${shadow}" stroke="${mid}"/><circle cx="32" cy="32" r="27" fill="none" stroke="${light}"/><path d="${path}" stroke="${light}" stroke-width="2" fill="none"/>`,
            ),
        )
    return pieces
}
