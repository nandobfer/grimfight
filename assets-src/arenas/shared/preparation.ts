// pnpm exec node assets-src/arenas/shared/preparation.ts [--check]
import sharp from "sharp"
import { readFile, writeFile } from "node:fs/promises"
import { svg, repeat } from "./art.ts"

const metal = `<defs><linearGradient id="brass"><stop stop-color="#52232a"/><stop offset=".16" stop-color="#ca6f29"/><stop offset=".3" stop-color="#fff1a1"/><stop offset=".46" stop-color="#df9139"/><stop offset=".76" stop-color="#702c1c"/><stop offset="1" stop-color="#f4b554"/></linearGradient><linearGradient id="silk"><stop stop-color="#290e22"/><stop offset=".19" stop-color="#b8232c"/><stop offset=".37" stop-color="#681129"/><stop offset=".66" stop-color="#df3731"/><stop offset=".85" stop-color="#991d31"/><stop offset="1" stop-color="#2c1021"/></linearGradient></defs>`
const flag = (d: number) => `<path d="M45 14V95" stroke="#201119" stroke-width="7"/><path d="M44 16V95" stroke="#ad6231" stroke-width="2"/>
<path d="M24 95l5-7h31l6 7-21 4Z" fill="url(#rock)" stroke="#a16a47"/>
<path d="M45 1l6 9-6 8-6-8Z M8 11l8 4h58l8-4-3 10-7-2H17l-6 2Z" fill="url(#brass)" stroke="#24101a"/>
<g transform="skewX(${d})"><path d="M16 16Q45 20 74 16L75 80l-9-7-21 20-24-18-7 6Z" fill="url(#silk)" stroke="#210e1c" stroke-width="2"/>
<path d="M19 17L18 74l5-4 22 19 21-20 6 5-1-57M23 20l-1 46m45 0-1-46" stroke="#e89842" fill="none"/>
${repeat(5, (i) => `<path d="M${23 + i * 11} 14v8" stroke="url(#gold)" stroke-width="5"/>`)}
${repeat(2, (i) => `<g transform="translate(${90 * i} 0) scale(${1 - i * 2} 1)" stroke="#361221" stroke-linejoin="round"><path fill="#ffeab0" d="M28 55l6-7-4-5 2-2 5 3L56 25l7-2-2 8-20 17 4 6-3 2-6-5-5 7Z"/><path fill="#8ca1af" stroke="none" d="M61 25L40 47l-2-2Z"/></g>`)}</g>`
const bell = (d: number) => `<path fill="url(#rock)" stroke="#21101c" stroke-width="2" d="M10 72h12V27h47v45h11V19H10Z"/>
<path d="M6 23l37-15 41 15v5H6Z" fill="url(#gold)" stroke="#23121c" stroke-width="2"/><path d="M12 23h64M15 34v33m60-33v33" stroke="#fdc774"/>
<g transform="rotate(${d * 5} 45 28)" fill="url(#brass)" stroke="#30101b" stroke-width="2"><circle cx="45" cy="30" r="6"/><circle cx="45" cy="66" r="6"/><path d="M22 63c12-5 0-31 23-31s11 26 23 31v4H22Z"/><path d="M29 55h32M33 41h24M24 62h42" stroke="#824020"/><path d="M45 43l5 6-5 5-5-5Z" fill="#fff7be" stroke-width="1"/></g><path d="M66 62q6 7 1 17l-2 6h5l-2-6" fill="none" stroke="#dc9752" stroke-width="2"/>`
const barrel = `<path fill="url(#gold)" d="M5 10Q-2 28 5 48Q20 55 35 48Q42 30 35 10Z"/><ellipse cx="20" cy="10" rx="15" ry="6" fill="#552723" stroke="#db9046"/>${repeat(4, (i) => `<path d="M${9 + 7 * i} 16v33" stroke="#401e22"/>`)}${repeat(2, (i) => `<path d="M3 ${19 + 20 * i}q16 6 34 0" stroke="#484253" stroke-width="5"/><path d="M3 ${17 + 20 * i}q16 6 34 0" stroke="#c1a599"/>`)}`
const props = [
    `<g transform="translate(9 31)">${barrel}</g><g transform="translate(34 39) scale(.83)">${barrel}</g><path d="M53 53h15v17H53Z M67 56q11-2 2 9" stroke="#dda963" fill="#734023"/><ellipse cx="60" cy="53" rx="9" ry="4" fill="#fff6cd"/>`,
    `<path fill="url(#gold)" stroke="#1c0e15" stroke-width="3" d="M10 40l35-6 22 10v34l-36 5-21-9Z"/><path fill="none" stroke="#cc8744" stroke-width="4" d="M12 41l20 9 34-5-33 35V51L12 72m22-22 31 26"/><path d="M57 51l14 1-4 7Q97 87 63 87T61 59Z" fill="url(#brass)" stroke="#461824"/>${repeat(12, (i) => `<ellipse cx="${37 + 17 * Math.sin(i)}" cy="${84 + 4 * Math.cos(3 * i)}" rx="5" ry="2.4" fill="#e89021" stroke="#ffde72"/>`)}`,
    `<path d="M45 25v68" stroke="#4c261c" stroke-width="12"/><path d="M6 45l32-28v12h46v35H38v12Z" fill="url(#gold)" stroke="#1a1119" stroke-width="4"/><path d="M61 46H28l14-10M28 46l14 10" fill="none" stroke="#ffebae" stroke-width="6"/>`,
]
const frames = [
    ...Array.from({ length: 8 }, (_, i) => flag(2 * Math.sin((i * Math.PI) / 4))),
    ...Array.from({ length: 8 }, (_, i) => bell(3 * Math.sin((i * Math.PI) / 4))),
    ...props,
]
const path = "public/assets/ui/courtyard.png"
const data = await sharp(svg(frames.length * 90, 100, metal + frames.map((f, i) => `<g transform="translate(${i * 90} 0)">${f}</g>`).join("")))
    .png()
    .toBuffer()
if (process.argv.includes("--check")) {
    if (!data.equals(await readFile(path))) throw Error("Outdated courtyard")
} else await writeFile(path, data)
