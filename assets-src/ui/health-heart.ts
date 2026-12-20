import { gilding, metal } from "./materials.ts"
const outline = "M32 58C27 53 4 37 4 23C4 6 22 1 32 15C42 1 60 6 60 23C60 37 37 53 32 58Z"
export const heart = `<defs>${gilding}${metal("ruby", ["#ff9d94", "#fa2541", "#9f052a", "#460723"])}</defs>
<path d="${outline}" stroke="#2e101e" stroke-width="5"/>
<path d="${outline}" stroke="url(#rim)" stroke-width="3" fill="url(#ruby)"/>
<path d="M9 24L21 13 32 22 43 13 55 24 32 51Z" fill="#ff2340" opacity=".65"/>
<path d="M9 24L24 29 32 51Z M43 13L55 24 39 30Z" fill="#ff8079" opacity=".6"/>
<path d="M12 20Q15 12 22 15" stroke="#fff3cb" stroke-width="5" stroke-linecap="round"/>`
