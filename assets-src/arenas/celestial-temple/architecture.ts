import { repeat, svg } from "../shared/art.ts"

export const materials = `<defs>
 <linearGradient id="marble" x1="0" y1="0" x2=".75" y2="1"><stop stop-color="#fffaf0"/><stop offset=".3" stop-color="#ded9d1"/><stop offset=".66" stop-color="#a9a7aa"/><stop offset="1" stop-color="#666b78"/></linearGradient>
 <linearGradient id="marbleCool" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="#d5e4ee"/><stop offset=".4" stop-color="#93aabd"/><stop offset="1" stop-color="#4b617a"/></linearGradient>
 <linearGradient id="skyOpen" x2="0" y2="1"><stop stop-color="#f4fcff"/><stop offset=".44" stop-color="#b9ddf2"/><stop offset="1" stop-color="#5c8fb9"/></linearGradient>
 <linearGradient id="lapis" x1="0" y1="0" x2=".9" y2="1"><stop stop-color="#5284cf"/><stop offset=".3" stop-color="#2453a1"/><stop offset=".75" stop-color="#122b67"/><stop offset="1" stop-color="#091737"/></linearGradient>
 <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4bd"/><stop offset=".25" stop-color="#f1cd76"/><stop offset=".58" stop-color="#b68036"/><stop offset="1" stop-color="#5e3819"/></linearGradient>
 <linearGradient id="sunGold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7c8"/><stop offset=".35" stop-color="#ffdf87"/><stop offset=".7" stop-color="#dca247"/><stop offset="1" stop-color="#895525"/></linearGradient>
 <radialGradient id="sunCore"><stop stop-color="#fffce7"/><stop offset=".4" stop-color="#ffe79a"/><stop offset=".78" stop-color="#e2a850"/><stop offset="1" stop-color="#9e642e"/></radialGradient>
 <radialGradient id="cloudTint"><stop stop-color="#ffffff" stop-opacity=".9"/><stop offset=".5" stop-color="#d7efff" stop-opacity=".48"/><stop offset="1" stop-color="#a4cef0" stop-opacity="0"/></radialGradient>
 <radialGradient id="cloudShade"><stop stop-color="#75a7d2" stop-opacity=".42"/><stop offset="1" stop-color="#6a9bc8" stop-opacity="0"/></radialGradient>
</defs>`

const mirror = (body: string) => `<g transform="scale(-1 1)">${body}</g>${body}`

function columnShaft(x: number, y: number, w: number, h: number) {
    const stripes = repeat(Math.max(1, Math.round(w / 2.5)), (i) => {
        const cx = x + (w * (i + 1)) / (Math.round(w / 2.5) + 1)
        return `<path d="M${cx.toFixed(2)} ${y + 2}V${y + h - 2}" stroke="${i % 2 ? "#fffaf0" : "#6e7683"}" stroke-width=".75" opacity=".56"/>`
    })
    return `<path d="M${x} ${y}H${x + w}V${y + h}H${x}Z" fill="url(#marble)" stroke="#1a2638" stroke-width="1.2"/>${stripes}
 <path d="M${x + 1.5} ${y + 1}V${y + h - 1}" stroke="#ffffff" stroke-width=".8" opacity=".55"/>`
}

const ray = (angle: number, r0: number, r1: number, half: number) => {
    const a = (angle * Math.PI) / 180,
        p = (r: number, da = 0) => [Math.cos(a + da) * r, Math.sin(a + da) * r] as const,
        [x0, y0] = p(r0),
        [xt, yt] = p(r1),
        [xl, yl] = p(r0, -half / r0),
        [xr, yr] = p(r0, half / r0)
    return `<path d="M${xl.toFixed(2)} ${yl.toFixed(2)}L${xt.toFixed(2)} ${yt.toFixed(2)} ${xr.toFixed(2)} ${yr.toFixed(2)}Z" fill="url(#sunGold)" stroke="#5c391a" stroke-width=".6"/>
 <path d="M${x0.toFixed(2)} ${y0.toFixed(2)}L${xt.toFixed(2)} ${yt.toFixed(2)}" stroke="#fff3b8" stroke-width=".55" opacity=".8"/>`
}

const sunDisc = svg(
    178,
    77,
    `${materials}<g transform="translate(89 0)">
 <path d="M-37 69V29Q-37 13 0 3Q37 13 37 29V69Z" fill="url(#lapis)" stroke="#152037" stroke-width="2.2"/>
 <path d="M-30 67V31Q-30 18 0 9Q30 18 30 31V67" fill="none" stroke="url(#brass)" stroke-width="2"/>
 ${mirror(`
 <rect x="34" y="33" width="49" height="36" fill="url(#skyOpen)" opacity=".88"/>
 <path d="M35 42Q44 37 53 41T70 38Q76 35 82 39" fill="none" stroke="#ffffff" stroke-width="2.2" opacity=".45"/>
 <circle cx="66" cy="51" r="4.4" fill="url(#brass)" stroke="#573719" stroke-width="1"/>
 ${repeat(8, (i) => `<path transform="translate(66 51) rotate(${i * 45})" d="M0 -5.5V-8" stroke="#ffe69a" stroke-width="1.1"/>`)}
 <path d="M33 26L44 16H85V26Z" fill="url(#marble)" stroke="#182235" stroke-width="1.8"/>
 <path d="M38 24L45 19H82" fill="none" stroke="#ffffff" stroke-width="1" opacity=".65"/>
 <rect x="32" y="26" width="54" height="8" fill="url(#marble)" stroke="#182235" stroke-width="1.6"/>
 <path d="M33 30H85" stroke="url(#brass)" stroke-width="2"/>
 ${repeat(11, (i) => `<rect x="${36 + i * 4.4}" y="31.5" width="1.8" height="1.8" fill="#d2ad62" opacity=".8"/>`)}
 ${columnShaft(42, 34, 8, 35)}${columnShaft(67, 34, 8, 35)}
 ${[42, 67].map((x) => `<g><path d="M${x - 2} 34H${x + 10}L${x + 8.2} 30H${x - 0.2}Z" fill="url(#brass)" stroke="#4b3218" stroke-width=".9"/><path d="M${x - 1} 68H${x + 9}L${x + 10.5} 73H${x - 2.5}Z" fill="url(#brass)" stroke="#4b3218" stroke-width=".9"/><path d="M${x} 41H${x + 8}M${x} 62H${x + 8}" stroke="#c4984e" stroke-width="1.2"/></g>`).join("")}
 <path d="M46 35H69V39Q58 46 46 39Z" fill="url(#lapis)" stroke="#0d1c3d" stroke-width="1"/>
 <path d="M47 37Q58 42 68 37" fill="none" stroke="url(#brass)" stroke-width="1.1"/>
 <path d="M31 69H88V73H29ZM27 73H89V77H25Z" fill="url(#marbleCool)" stroke="#172438" stroke-width="1.4"/>
 <path d="M29 71H88M27 75H89" stroke="#efe9dc" opacity=".65" stroke-width=".8"/>
 `)}
 <g transform="translate(0 36)">
 ${repeat(16, (i) => ray(i * 22.5, 22, i % 2 ? 28.8 : 32.4, i % 2 ? 3.1 : 4.5))}
 ${repeat(16, (i) => `<path transform="rotate(${i * 22.5 + 11.25})" d="M0 -24V-26.5" stroke="#fff4bc" stroke-width="1.25" opacity=".9"/>`)}
 </g><circle cy="36" r="24.6" fill="#3a2513" stroke="#1f140c" stroke-width="1.6"/>
 <circle cy="36" r="23.2" fill="url(#sunGold)" stroke="#835224" stroke-width="1.3"/>
 <circle cy="36" r="19.6" fill="none" stroke="#fff0b0" stroke-width="1.6" opacity=".9"/>
 <circle cy="36" r="18.1" fill="url(#sunCore)" stroke="#9b662d" stroke-width="1.2"/>
 ${repeat(24, (i) => `<path transform="translate(0 36) rotate(${i * 15})" d="M0 -17.4V-11.2" stroke="${i % 2 ? "#f7d482" : "#a96d2e"}" stroke-width="${i % 2 ? 1.15 : 0.7}" opacity=".85"/>`)}
 <circle cy="36" r="11.2" fill="url(#sunGold)" stroke="#93602a" stroke-width="1.3"/>
 <circle cy="36" r="8.2" fill="none" stroke="#fff4c6" stroke-width="1.1"/>
 ${repeat(8, (i) => `<path transform="translate(0 36) rotate(${i * 45})" d="M0 -13.5Q2.4 -12.5 1.2 -10.5Q0 -11.8 -1.2 -10.5Q-2.4 -12.5 0 -13.5Z" fill="#fff1ad" opacity=".9"/>`)}
 <circle cy="36" r="5.1" fill="#fffbe3" stroke="#bb7d34" stroke-width="1.3"/>
 <path d="M0 31.8L1.8 35.2 0 40.2 -1.8 35.2Z" fill="#ffffff" opacity=".92"/>
 <path d="M-25 61Q-17 67 -9 66M25 61Q17 67 9 66" fill="none" stroke="url(#brass)" stroke-width="2.2" stroke-linecap="round"/>
 <path d="M-30 67H30V70H-30ZM-35 70H35V73H-35ZM-40 73H40V77H-40Z" fill="url(#marble)" stroke="#172337" stroke-width="1.5"/>
 <path d="M-39 74H39M-34 71H34" stroke="#fff8e8" stroke-width=".8" opacity=".7"/>
 ${[-17, 0, 17].map((x) => `<circle cx="${x}" cy="71.5" r="2.1" fill="url(#brass)" stroke="#5c3b1b" stroke-width=".6"/>`).join("")}
 <path d="M0 2L3.2 7.5 0 13 -3.2 7.5Z" fill="url(#sunGold)" stroke="#68411d" stroke-width=".8"/>
</g>`,
)

const column = svg(
    60,
    100,
    `${materials}<g transform="translate(6 0) scale(.8 1)">
 <path d="M4 92H56L59 97H1Z" fill="#33465e" opacity=".44"/>
 <path d="M7 86H53L57 92H3Z" fill="url(#marble)" stroke="#172438" stroke-width="1.8"/>
 <path d="M11 80H49L53 86H7Z" fill="url(#marbleCool)" stroke="#172438" stroke-width="1.7"/>
 <path d="M9 84H51M5 90H55" stroke="#fff8e8" stroke-width=".9" opacity=".65"/>
 ${columnShaft(19, 21, 22, 60)}
 <path d="M17 19H43V24H17ZM15 24H45L49 28H11Z" fill="url(#brass)" stroke="#4d3218" stroke-width="1.4"/>
 <path d="M10 15C10 7 22 5 24 12C25 17 19 19 16 15M50 15C50 7 38 5 36 12C35 17 41 19 44 15" fill="url(#marble)" stroke="#172235" stroke-width="1.5"/>
 <path d="M10 15C11 11 16 10 18 13M50 15C49 11 44 10 42 13" fill="none" stroke="#f4d47e" stroke-width="1.3"/>
 <path d="M20 6H40L43 11H17Z" fill="url(#marble)" stroke="#172438" stroke-width="1.6"/>
 <path d="M18 9H42" stroke="url(#brass)" stroke-width="1.5"/>
 <circle cx="30" cy="4.2" r="2.4" fill="url(#sunGold)" stroke="#69421c" stroke-width=".7"/>
 <path d="M19 26H41M19 79H41" stroke="url(#brass)" stroke-width="1.7"/>
 <path d="M19 43Q30 39 41 43M19 61Q30 65 41 61" fill="none" stroke="#1e395a" stroke-width="1.2" opacity=".7"/>
 <path d="M29 30V46M27 48L30 52 33 48 30 44Z" fill="url(#lapis)" stroke="#0e1d3d" stroke-width=".6"/>
 <g transform="translate(30 69)" fill="none" stroke="url(#brass)" stroke-width="1"><path d="M-9 0Q-6 -4 0 0Q6 4 9 0M-5 2Q0 5 5 2"/><circle r="1.4" fill="#f9d77b" stroke="none"/></g>
</g>`,
)

const blueDrape = svg(
    87,
    37,
    `${materials}<g>
 <path d="M6 7Q22 31 43 21Q65 10 81 6L80 14Q64 22 44 32Q24 38 8 17Z" fill="url(#lapis)" stroke="#0a1939" stroke-width="1.7"/>
 <path d="M9 11Q24 28 43 20Q64 12 78 9" fill="none" stroke="#8cb7ef" stroke-width="1.1" opacity=".68"/>
 <path d="M12 16Q26 31 43 25M18 12Q27 24 41 19M58 15Q70 12 79 10" fill="none" stroke="#071532" stroke-width="1.1" opacity=".55"/>
 <path d="M13 17Q26 33 43 30Q62 25 77 15L76 18Q61 28 43 33Q24 35 11 20Z" fill="#173676" stroke="#081632" stroke-width=".9"/>
 ${repeat(13, (i) => `<circle cx="${15 + i * 4.75}" cy="${18 + 12 * Math.sin(((i + 0.5) / 13) * Math.PI)}" r=".95" fill="#f8d47b" stroke="#67421e" stroke-width=".35"/>`)}
 ${[6, 81].map((x) => `<g transform="translate(${x} 7)"><circle r="5.6" fill="url(#brass)" stroke="#4d3218" stroke-width="1.1"/><circle r="3.3" fill="url(#lapis)" stroke="#fff0b0" stroke-width=".7"/>${repeat(8, (i) => `<path transform="rotate(${i * 45})" d="M0 -6.3V-8" stroke="#ffe69a" stroke-width=".95"/>`)}<circle r="1.2" fill="#fff6c8"/></g>`).join("")}
 <g transform="translate(44 29) scale(.7)"><circle cy="2.5" r="1.8" fill="url(#brass)" stroke="#563718" stroke-width=".6"/><path d="M-1.7 4H1.7L2.6 9.2Q1 11 0 10.2Q-1 11 -2.6 9.2Z" fill="url(#lapis)" stroke="#0b1a39" stroke-width=".8"/><path d="M-1.7 5.3H1.7" stroke="#f6d37b" stroke-width="1.1"/></g>
</g>`,
)

// This layer and the clouds share a pitch. The wide horizon behind them
// uses the wall pitch, which differs on each board.
const skyGallery = svg(
    24,
    96,
    `${materials}<ellipse cx="12" cy="33" rx="12" ry="7" fill="url(#cloudTint)"/>
    <ellipse cx="10" cy="84" rx="10" ry="4" fill="url(#cloudTint)"/>`,
)

function skyBay(i: number, east: boolean) {
    return svg(
        97,
        96,
        `${materials}<defs>
      <linearGradient id="horizon" x2="0" y2="1"><stop stop-color="#2363ac"/><stop offset=".38" stop-color="#82cff8"/><stop offset=".51" stop-color="#fff3ca"/><stop offset="1" stop-color="#537fc4"/></linearGradient>
      <linearGradient id="cumulus" x2="0" y2="1"><stop stop-color="#fffef4"/><stop offset=".35" stop-color="#e7f6ff"/><stop offset="1" stop-color="#86acd9"/></linearGradient>
    </defs><g ${east ? 'transform="translate(97) scale(-1 1)"' : ""}>
    <rect width="97" height="96" fill="url(#horizon)"/>
    <path d="M3 47L${15 + i * 4} 29L30 44L42 38L54 46L70 32L81 44L96 36V64H3Z" fill="#769dd0" opacity=".72"/>
    <path d="M0 53Q4 45 12 47C15 39 28 40 31 49Q41 45 46 52C52 40 65 42 68 48Q75 45 79 51Q92 43 97 47V71H0Z" fill="url(#cumulus)"/>
    <g transform="translate(${i * 3 - 6} ${i * 2})"><path d="M-8 71Q-4 58 10 59C14 47 34 47 37 64Q47 60 51 68Q60 55 71 61C74 50 89 49 93 59Q104 54 112 65V85H-8Z" fill="url(#cumulus)"/>
    <path d="M4 25Q9 19 15 21Q22 8 32 21Q39 19 46 25Z" fill="#f8fcff" opacity=".8"/></g>
    <path d="M0 0H6V96H0ZM91 0H97V96H91Z" fill="url(#marble)" stroke="#172337" stroke-width="2"/>
    <path d="M0 0H65V3H0ZM0 76H65V96H0Z" fill="url(#lapis)" stroke="#172337" stroke-width="1.5"/>
    ${repeat(6, (j) => `<path transform="translate(${8 + 10 * j} 77)" d="M-4 0H4L2 4Q6 9 2 12L4 15H-4L-2 12Q-6 9 -2 4Z" fill="url(#marble)" stroke="#172337"/>`)}
    <path d="M0 74H65V79H0ZM0 90H65V96H0Z" fill="url(#marble)" stroke="#203550" stroke-width="1.5"/>
    <path d="M0 2H65M0 76H65M0 93H65" stroke="#efc473" stroke-width="1.5"/>
    <path d="M60 74L63 69L66 74V96H60Z" fill="url(#brass)" stroke="#172337"/>
    </g>`,
    )
}

function wallCourse(seed: number) {
    const drapeColor = seed % 2 ? "#2454a3" : "#1c448f",
        gold = (seed + 1) % 3 === 0,
        fold = 4 + (seed % 4) * 1.8,
        cloudShift = 5 + (seed % 4) * 8,
        pillarX = [0, 56]
    const balusters = repeat(7, (i) => {
        const x = 9 + i * 7.5,
            h = 7.5 + ((i + seed) % 2) * 0.6
        return `<g transform="translate(${x} 51)"><path d="M-1.1 0H1.1V2.4Q2.6 3.7 2.2 4.9Q2 6.3 1.3 7.4H-1.3Q-2 6.3 -2.2 4.9Q-2.6 3.7 -1.1 2.4Z" fill="url(#marbleCool)" stroke="#1b2b3f" stroke-width=".65"/><ellipse cy="${4.4}" rx="2.5" ry="1" fill="url(#brass)" opacity=".75"/><rect x="-2.2" y="${h}" width="4.4" height="1.2" fill="url(#marbleCool)" stroke="#1b2b3f" stroke-width=".45"/></g>`
    })
    return svg(
        64,
        64,
        `${materials}
 <rect width="64" height="64" fill="#14243a"/>
 <rect x="6" y="10" width="52" height="38" fill="url(#skyOpen)"/>
 <g opacity=".66">
   <ellipse cx="${15 + cloudShift}" cy="${29 + (seed % 3) * 4}" rx="13" ry="3.8" fill="#ffffff" opacity=".56"/>
   <ellipse cx="${35 + cloudShift * 0.4}" cy="${19 + (seed % 2) * 5}" rx="16" ry="3.1" fill="#ffffff" opacity=".5"/>
   <ellipse cx="${46 - cloudShift * 0.3}" cy="${39 - (seed % 3) * 3}" rx="12" ry="3" fill="#eaf8ff" opacity=".48"/>
   <path d="M8 ${41 + (seed % 3)}l10 -4 8 3 11 -5 17 3" fill="none" stroke="#7cb2da" stroke-width="1.1" opacity=".42"/>
 </g>
 <rect x="5" y="10" width="54" height="39" fill="none" stroke="#192b43" stroke-width="1.4"/>
 <path d="M6 12H58M6 47H58" stroke="url(#brass)" stroke-width="1.25"/>
 ${repeat(15, (i) => `<circle cx="${8 + i * 3.45}" cy="13.3" r=".88" fill="url(#brass)" stroke="#5c3d1c" stroke-width=".25"/>`)}
 ${pillarX.map((x) => `<g>${columnShaft(x + 1.5, 9, 6.5, 40)}<path d="M${x} 10H${x + 9.5}L${x + 8.3} 6.8H${x + 1.2}Z" fill="url(#brass)" stroke="#513519" stroke-width=".8"/><path d="M${x + 0.4} 49H${x + 9.1}L${x + 10.2} 52H${x - 0.8}Z" fill="url(#brass)" stroke="#513519" stroke-width=".8"/><path d="M${x + 2.8} 16V42M${x + 6.6} 16V42" stroke="#f8f1e4" stroke-width=".55" opacity=".5"/></g>`).join("")}
 <path d="M10 11H54V${16 + (seed % 2)}Q${48 - fold * 0.3} ${23 + fold} 32 ${19 + (seed % 3)}Q${16 + fold * 0.3} ${23 + fold} 10 ${16 + (seed % 2)}Z" fill="${drapeColor}" stroke="#0c1c41" stroke-width="1.1"/>
 <path d="M12 13Q22 ${22 + (seed % 3)} 32 18Q42 ${22 - (seed % 3)} 52 13" fill="none" stroke="#8ab7ef" stroke-width=".8" opacity=".62"/>
 <path d="M14 14Q23 ${20 + fold * 0.5} 32 18M50 14Q41 ${20 + (fold - 4) * 0.5} 32 18" fill="none" stroke="#0d214f" stroke-width=".7" opacity=".72"/>
 ${repeat(10, (i) => `<circle cx="${12 + i * 4.45}" cy="${15.2 + (seed % 2 ? 1.3 : 2) * Math.sin((i / 10) * Math.PI)}" r=".62" fill="#f6d687" opacity=".85"/>`)}
 <g transform="translate(32 34)">
  <circle r="7.6" fill="url(#brass)" stroke="#503418" stroke-width="1.05"/>
  <circle r="5.9" fill="url(#lapis)" stroke="#f3d481" stroke-width=".9"/>
  ${repeat(8, (i) => `<path transform="rotate(${i * 45 + (seed % 4) * 11.25})" d="M0 -7.9V-9.9" stroke="#fff0a9" stroke-width="1.05" opacity=".9"/>`)}
  <circle r="2.5" fill="url(#sunGold)" stroke="#775021" stroke-width=".5"/>
  <path d="${gold ? "M0 -4.8L1.05 -1.3 4.2 0 1.05 1.3 0 4.8 -1.05 1.3 -4.2 0 -1.05 -1.3Z" : "M-2.2 0H2.2M0 -2.2V2.2"}" fill="${gold ? "#fff3b2" : "none"}" stroke="#fff1b4" stroke-width=".85" stroke-linecap="round"/>
 </g>
 <path d="M0 0H64V9.5H0ZM0 49H64V64H0Z" fill="url(#marble)" stroke="#172236" stroke-width="1.4"/>
 <path d="M0 3.2H64M0 51.3H64M0 59.3H64" stroke="url(#brass)" stroke-width="1.15"/>
 <path d="M0 8.1H64M0 53.4H64" stroke="#fff6e5" stroke-width=".65" opacity=".64"/>
 ${repeat(16, (i) => `<rect x="${1 + i * 4}" y="5.2" width="2.2" height="1.7" fill="${i % 3 === seed % 3 ? "url(#brass)" : "#b8b2aa"}" opacity=".9"/>`)}
 <path d="M0 58.8H64V64H0Z" fill="url(#marbleCool)" stroke="#172438" stroke-width="1.1"/>
 <g>${balusters}</g>
 <rect x="0" y="50" width="64" height="2.1" fill="url(#marble)" stroke="#1a293d" stroke-width=".7"/>
 <rect x="0" y="58.9" width="64" height="1.9" fill="url(#marble)" stroke="#1a293d" stroke-width=".7"/>
  ${repeat(3, (i) => `<path d="M${3 + i * 23} 10.9H${16 + i * 21}V12.6H${3 + i * 23}Z" fill="#e8b75e" opacity="${seed % 2 ? 0.38 : 0.52}"/>`)}
  <path d="M0 0H5V52H0Z" fill="#17243b"/>`,
    )
}

function northWestCorner() {
    return `<rect width="64" height="64" fill="#17263c"/>
 <rect x="15" y="14" width="49" height="50" fill="url(#skyOpen)"/>
 <path d="M19 30Q27 25 34 29T48 27Q55 25 64 29V35Q54 38 46 34T19 37Z" fill="#ffffff" opacity=".5"/>
 <path d="M17 51Q30 46 39 49T64 47V54Q49 57 39 53T17 56Z" fill="#e9f7ff" opacity=".44"/>
 <rect x="0" y="0" width="64" height="16" fill="url(#marble)" stroke="#172236" stroke-width="1.4"/>
 <rect x="0" y="0" width="16" height="64" fill="url(#marble)" stroke="#172236" stroke-width="1.4"/>
 <path d="M0 5.6H64M0 11.8H64M5.6 0V64M11.8 0V64" stroke="url(#brass)" stroke-width="1.2"/>
 <path d="M0 14.2H64M14.2 0V64" stroke="#fff6e6" stroke-width=".7" opacity=".62"/>
 ${repeat(12, (i) => `<rect x="${18 + i * 3.8}" y="7.2" width="1.9" height="1.8" fill="#c9a25b" opacity=".75"/>`)}
 ${repeat(12, (i) => `<rect x="7.2" y="${18 + i * 3.8}" width="1.8" height="1.9" fill="#c9a25b" opacity=".75"/>`)}
 <path d="M15 11L10 17H13L9 23H12L8 29H15V15Z" fill="url(#lapis)" stroke="#0c1c3f" stroke-width=".8"/>
 <path d="M11 11L6 17H9L5 23H8L4 29H11V15Z" fill="url(#lapis)" stroke="#0c1c3f" stroke-width=".8"/>
 <path d="M2 39H8L7 45 8 51H2L3 45Z" fill="url(#lapis)" stroke="#0c1c3f" stroke-width=".7" opacity=".85"/>
 <g transform="translate(17 17)">
  <path d="M-14 -6L-6 -14H10L15 -9V10L9 15H-11L-15 9Z" fill="url(#marble)" stroke="#162337" stroke-width="1.7"/>
  <path d="M-11 -5L-5 -11H9L12 -7V9L8 12H-10L-12 7Z" fill="url(#lapis)" stroke="url(#brass)" stroke-width="1.1"/>
  ${repeat(8, (i) => `<path transform="rotate(${i * 45})" d="M0 -11.5V-14" stroke="#f5d486" stroke-width="1.1"/>`)}
  <circle r="7.4" fill="url(#brass)" stroke="#4c3117" stroke-width="1.1"/>
  <circle r="5.7" fill="url(#sunGold)" stroke="#805020" stroke-width=".8"/>
  <circle r="3.8" fill="url(#sunCore)" stroke="#a0692f" stroke-width=".5"/>
  <path d="M0 -3.2L.9 -.9 3.2 0 .9 .9 0 3.2 -.9 .9 -3.2 0 -.9 -.9Z" fill="#fffbe4"/>
 </g>
 <path d="M16 32H64V39H16Z" fill="url(#lapis)" stroke="#0a1938" stroke-width="1.1"/>
 <path d="M17 34.3Q36 44 62 34.3M27 34.5Q42 40 54 34.5" fill="none" stroke="#8ab5ee" stroke-width=".8" opacity=".6"/>
 <path d="M32 16V64H39V16Z" fill="url(#lapis)" stroke="#0a1938" stroke-width="1.1"/>
 <path d="M34.4 17Q43 36 34.4 62M36.7 17Q45 36 36.7 62" fill="none" stroke="#85b3ed" stroke-width=".7" opacity=".56"/>
 <g transform="translate(32 16) rotate(90)"><circle r="2" fill="url(#brass)"/><path d="M-1.5 2H1.5L2.3 6.4Q0 8 -2.3 6.4Z" fill="url(#lapis)" stroke="#f1cc77" stroke-width=".55"/></g>
 <rect x="15" y="38" width="49" height="4.2" fill="url(#marble)" stroke="#182336" stroke-width=".9"/>
 <rect x="38" y="15" width="4.2" height="49" fill="url(#marble)" stroke="#182336" stroke-width=".9"/>
 <path d="M15 40.2H64M40.2 15V64" stroke="url(#brass)" stroke-width="1"/>
 ${repeat(6, (i) => `<g transform="translate(${47 + i * 2.9} 45)"><path d="M-.7 0H.7V2Q1.5 3 1.3 4Q1 5 .8 6H-.8Q-1 5 -1.3 4Q-1.5 3 -.7 2Z" fill="url(#marbleCool)" stroke="#1b2a3e" stroke-width=".45"/></g>`)}`
}

function wall(side: string, i: number) {
    if (side.length === 2) {
        const rotation = { nw: 0, ne: 90, se: 180, sw: 270 }[side as "nw" | "ne" | "se" | "sw"]
        return svg(64, 64, `${materials}<g transform="rotate(${rotation} 32 32)">${northWestCorner()}</g>`)
    }
    if (side === "e" || side === "w") return skyBay(i, side === "e")
    // n0 always follows the northwest corner. The clock crosses the top
    // edge in classic landscape and moves right in the wider presets.
    if (side === "n" && i === 0)
        return svg(
            64,
            64,
            `${materials}
       <rect width="64" height="64" fill="#101e39"/>
       <path d="M0 0H64V49H0Z" fill="url(#lapis)" opacity=".28"/>
       <path d="M1 51V3H63V51Z M3 50V9L9 5H55L61 9V50" fill="none" stroke="#394358" stroke-width="1.2"/>
       <path d="M0 1H64M0 51H64" stroke="#685539" stroke-width="1.6"/>
       <path d="M0 54H64V64H0Z" fill="url(#marble)" stroke="#172337"/>
       <path d="M0 54H64M0 62H64" stroke="#edc579" stroke-width="1.6"/>
       ${repeat(8, (j) => `<path d="M${j * 8} 55h8l-4 5Z" fill="url(#brass)" stroke="#48445a"/>`)}`,
        )
    if (side === "s")
        return svg(
            64,
            64,
            `${materials}
        <rect width="64" height="64" fill="#17243a"/>
        ${repeat(
            4,
            (j) => `<g transform="translate(0 ${j * 16})">
         <path d="M0 0H64V9H0Z" fill="url(#marble)"/><path d="M0 1H64" stroke="#fff7e8"/>
         <path d="M${12 + ((i * 13 + j * 21) % 40)} 0l-2 9" stroke="#535b6c"/>
         <path d="M0 10H64V15H0Z" fill="url(#marbleCool)"/><path d="M0 12H64" stroke="#f2ca76"/></g>`,
        )}
        <path d="M0 22H64V42H0Z" fill="#183774" stroke="#e5b765" stroke-width="2"/>
        ${repeat(2, (j) => `<path transform="translate(${j * 64} 32) scale(${j ? -1 : 1} 1)" d="M0 0H22M6 0l6 -5 6 5 -6 5Z" fill="url(#brass)" stroke="#f7d685"/>`)}
        <g transform="translate(32 32)">${repeat(12, (j) => ray(j * 30, 7, j % 2 ? 11 : 13, 2))}<circle r="8" fill="url(#sunCore)" stroke="#72461f"/><circle r="5" fill="none" stroke="#fff3b5"/></g>`,
        )
    return wallCourse(i)
}

export function architecture() {
    const pieces: Record<string, Buffer> = {
        sunDisc,
        marbleColumn: column,
        blueDrape,
        skyGallery,
    }
    for (const side of ["n", "s", "e", "w"]) for (let i = 0; i < 4; i++) pieces[side + i] = wall(side, i)
    for (const side of ["nw", "ne", "sw", "se"]) pieces[side] = wall(side, 4)
    return pieces
}
