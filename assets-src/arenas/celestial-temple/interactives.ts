import { paint } from "../shared/interactives.ts"
import { repeat } from "../shared/art.ts"
import { celestialTemple } from "../../../src/game/systems/Arena/themes/CelestialTemple.ts"
import { materials } from "./architecture.ts"

const local = `<defs>
 <linearGradient id="robe" x1="0" y1="0" x2=".88" y2="1"><stop stop-color="#477bba"/><stop offset=".34" stop-color="#275499"/><stop offset=".78" stop-color="#15336f"/><stop offset="1" stop-color="#0b1d43"/></linearGradient>
 <linearGradient id="robeLight" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6a9ed7"/><stop offset=".55" stop-color="#386ab0"/><stop offset="1" stop-color="#1b3c7d"/></linearGradient>
 <linearGradient id="skin" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#f4d1ab"/><stop offset=".56" stop-color="#dca67f"/><stop offset="1" stop-color="#aa7355"/></linearGradient>
 <linearGradient id="goldBox" x1="0" y1="0" x2=".65" y2="1"><stop stop-color="#fff3b4"/><stop offset=".23" stop-color="#f5cf75"/><stop offset=".56" stop-color="#c28b3d"/><stop offset=".8" stop-color="#845222"/><stop offset="1" stop-color="#4e2d14"/></linearGradient>
 <linearGradient id="enamel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3768b6"/><stop offset=".42" stop-color="#173776"/><stop offset="1" stop-color="#07183b"/></linearGradient>
 <linearGradient id="curtain" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#3f74bc"/><stop offset=".34" stop-color="#214d96"/><stop offset=".76" stop-color="#122c64"/><stop offset="1" stop-color="#091a3e"/></linearGradient>
 <linearGradient id="doorVoid" x2=".2" y2="1"><stop stop-color="#132852"/><stop offset=".5" stop-color="#0b1a39"/><stop offset="1" stop-color="#061025"/></linearGradient>
 <linearGradient id="shopNiche" x2=".25" y2="1"><stop stop-color="#c5e3f5"/><stop offset=".38" stop-color="#6a9ac7"/><stop offset=".76" stop-color="#2e548a"/><stop offset="1" stop-color="#17305b"/></linearGradient>
 <radialGradient id="portalLight"><stop stop-color="#fff6cc" stop-opacity=".8"/><stop offset=".45" stop-color="#ffe59b" stop-opacity=".34"/><stop offset="1" stop-color="#ffe59b" stop-opacity="0"/></radialGradient>
 <radialGradient id="chestLight"><stop stop-color="#fffbd9"/><stop offset=".4" stop-color="#ffe69a" stop-opacity=".78"/><stop offset="1" stop-color="#f7c864" stop-opacity="0"/></radialGradient>
 <radialGradient id="coinGlow"><stop stop-color="#ffec9e" stop-opacity=".72"/><stop offset="1" stop-color="#ffd977" stop-opacity="0"/></radialGradient>
</defs>`

const shopFacade = `<g>
 <path d="M9 68V29Q9 19 21 18H75Q87 19 87 29V68Z" fill="url(#marbleCool)" stroke="#162236" stroke-width="2.2"/>
 <path d="M13 68V31Q13 23 23 22H73Q83 23 83 31V68Z" fill="url(#shopNiche)" stroke="#1b2e49" stroke-width="1.2"/>
 ${repeat(9, (i) => `<path d="M48 48L${48 + 34 * Math.cos((i * Math.PI) / 4)} ${48 + 34 * Math.sin((i * Math.PI) / 4)}" stroke="#fff3c0" stroke-width="${i % 2 ? 0.8 : 1.6}" opacity=".22"/>`)}
 <path d="M6 29L48 8 90 29V34H6Z" fill="url(#marble)" stroke="#162236" stroke-width="2.3"/>
 <path d="M11 29L48 12.3 85 29Z" fill="url(#curtain)" stroke="url(#brass)" stroke-width="1.45"/>
 <path d="M10 33H86" stroke="url(#brass)" stroke-width="1.8"/>
 <g transform="translate(48 24)">
  <circle r="7.7" fill="url(#brass)" stroke="#4e3117" stroke-width="1.2"/>
  <circle r="5.8" fill="url(#lapis)" stroke="#f5db95" stroke-width=".85"/>
  ${repeat(12, (i) => `<path transform="rotate(${i * 30})" d="M0 -8.6V-10.7" stroke="#fff0ae" stroke-width="${i % 2 ? 0.85 : 1.2}" opacity=".88"/>`)}
  <circle r="2.2" fill="url(#sunGold)"/><path d="M0 -3.8L.8 -1 3.8 0 .8 1 0 3.8 -.8 1 -3.8 0 -.8 -1Z" fill="#fff8d4"/>
 </g>
 <rect x="8" y="32" width="80" height="9" fill="url(#marble)" stroke="#19273c" stroke-width="1.7"/>
 ${repeat(17, (i) => `<rect x="${11 + i * 4.4}" y="35.1" width="2.1" height="2.7" fill="${i % 4 === 1 ? "url(#brass)" : "#b6b5b4"}" opacity=".9"/>`)}
 <path d="M8 40.3H88" stroke="url(#brass)" stroke-width="1.3"/>
 <g>${[10, 78].map((x) => `<path d="M${x} 41H${x + 8}V83H${x}Z" fill="url(#marble)" stroke="#172437" stroke-width="1.4"/><path d="M${x + 3} 44V78M${x + 5.6} 44V78" stroke="#8f8a86" stroke-width=".75" opacity=".7"/><path d="M${x - 1.1} 42H${x + 9.1}L${x + 7.6} 37.6H${x + 0.4}Z" fill="url(#brass)" stroke="#503317" stroke-width=".85"/><path d="M${x - 1.6} 82H${x + 9.6}L${x + 10.8} 86H${x - 2.7}Z" fill="url(#brass)" stroke="#503317" stroke-width=".85"/><path d="M${x + 1} 47H${x + 7}" stroke="url(#brass)" stroke-width="1"/>`).join("")}</g>
 <path d="M24 41Q31 48 39 43L38 56Q32 51 26 55Z" fill="url(#curtain)" stroke="#091a3e" stroke-width="1"/>
 <path d="M72 41Q65 48 57 43L58 56Q64 51 70 55Z" fill="url(#curtain)" stroke="#091a3e" stroke-width="1"/>
 <path d="M26 44Q32 49 37 45M70 44Q64 49 59 45" fill="none" stroke="#91b9e9" stroke-width=".8" opacity=".58"/>
</g>`

const shopCounter = `<g>
 <path d="M5 67L11 62H85L91 67V71H5Z" fill="url(#marble)" stroke="#142034" stroke-width="2"/>
 <path d="M7.5 67.7H88.5" stroke="#fff9e9" stroke-width="1" opacity=".8"/>
 <path d="M7 67H89" stroke="url(#brass)" stroke-width="1.5"/>
 <path d="M9 71H87L83 87H13Z" fill="url(#marbleCool)" stroke="#142034" stroke-width="2"/>
 <path d="M20 74H76L73 84.6H23Z" fill="url(#enamel)" stroke="url(#brass)" stroke-width="1.5"/>
 <path d="M22 75.3H74M24 83.2H72" stroke="#fff3ba" stroke-width=".7" opacity=".55"/>
 <g transform="translate(48 79.2)">
  <circle r="4.1" fill="url(#brass)" stroke="#573819" stroke-width=".7"/>
  <circle r="2.5" fill="url(#sunGold)"/>
  ${repeat(8, (i) => `<path transform="rotate(${i * 45})" d="M0 -5.2V-6.6" stroke="#ffe8a2" stroke-width=".75"/>`)}
  <circle r="1" fill="#fff9d5"/>
 </g>
 ${[15, 81].map((x) => `<path d="M${x} 72V86" stroke="url(#brass)" stroke-width="2"/><circle cx="${x}" cy="74.2" r="1.25" fill="#f7d47e" stroke="#6a451c" stroke-width=".45"/>`).join("")}
 <path d="M12 86H84" stroke="#23364e" stroke-width="1.5" opacity=".8"/>
</g>`

const shopWares = `<g transform="translate(64 61.6)">
 <path d="M0 0H12L11 4.5H1Z" fill="url(#lapis)" stroke="#0a1835" stroke-width=".9"/>
 <path d="M1.2 .8H11" stroke="#f4d485" stroke-width=".7"/>
 <path d="M3 1.2L8.8 4M9 1.2L3.2 4" stroke="#a8c7e8" stroke-width=".45" opacity=".7"/>
 <circle cx="13" cy="1.8" r="2.4" fill="url(#sunGold)" stroke="#74481e" stroke-width=".55"/>
 <circle cx="12.4" cy="1.2" r=".65" fill="#fffbe0"/>
</g>`

const shopMerchant = `<g>
 <path d="M35 45L30 67H60L55 45Z" fill="url(#robe)" stroke="#0a1733" stroke-width="1.6"/>
 <path d="M41 44L48 50 55 44 52 67H43Z" fill="url(#marble)" stroke="#7a6a52" stroke-width=".9"/>
 <path d="M46 47L48 51 50 47V67H46Z" fill="url(#lapis)" stroke="#b9914a" stroke-width=".65"/>
 <path d="M31 44Q38 40 44 41L45 51 36 53Z" fill="url(#robeLight)" stroke="#0a1733" stroke-width="1.4"/>
 <path d="M55 42Q63 43 66 47L64 52Q59 49 53 49Z" fill="url(#robeLight)" stroke="#0a1733" stroke-width="1.4"/>
 <circle cx="65.3" cy="49.2" r="3.2" fill="url(#skin)" stroke="#482e1e" stroke-width="1"/>
 <path d="M38 23Q43 18 49 20 57 21 58 30L56 38 47 42 39 37 36 30Z" fill="#d9d2c3" stroke="#443f40" stroke-width="1.1"/>
 <ellipse cx="47" cy="34.5" rx="9.4" ry="10.7" fill="url(#skin)" stroke="#4a2d1e" stroke-width="1.3"/>
 <path d="M39 32Q40.5 27 45 27 47.4 24.8 50 27 55 27.8 55.5 33" fill="none" stroke="#d3cbbb" stroke-width="2.4" stroke-linecap="round"/>
 <path d="M40.5 35Q44 32.2 47.6 35.6 51 32.3 54 35.2" fill="none" stroke="#473027" stroke-width="1.1"/>
 <path d="M41.2 36.7L44 37M50 37L52.8 36.5" stroke="#241917" stroke-width="1.25" stroke-linecap="round"/>
 <path d="M47.2 35.2L46.5 40.2 48.7 40" fill="none" stroke="#8d5d44" stroke-width="1"/>
 <path d="M41.1 42.1Q44.5 45.8 47.4 43.9Q50.8 45.7 53.3 41.8L52.1 48.5Q47.3 52.5 42.5 48.3Z" fill="#e8e1d2" stroke="#5a5048" stroke-width=".8"/>
 <path d="M43.8 43.8H51" stroke="#b5aca0" stroke-width=".7"/>
 <path d="M39.4 27.2Q47.4 23.6 55.2 27.4" fill="none" stroke="url(#brass)" stroke-width="2.1"/>
 <path d="M40.8 26.6L38.9 25.7M55 26.6L56.9 25.6" stroke="url(#brass)" stroke-width="1.1"/>
 <path d="M45.7 25.6L47.3 23.2 48.9 25.6 47.3 27.2Z" fill="url(#sunGold)" stroke="#835323" stroke-width=".55"/>
 <path d="M52.4 46Q60 47.3 66.8 48.5" fill="none" stroke="#f0cc78" stroke-width="1.6"/>
 <path d="M54 56.6L60 57.4 64 56" fill="none" stroke="url(#brass)" stroke-width="1.2"/>
</g>`

const tavernPavilion = `<g>
 <path d="M7 31L48 8 89 31V36H7Z" fill="url(#marble)" stroke="#162236" stroke-width="2.3"/>
 <path d="M12 31L48 12.5 84 31Z" fill="none" stroke="url(#brass)" stroke-width="1.5"/>
 <path d="M10 35H86" stroke="url(#brass)" stroke-width="1.7"/>
 <circle cx="48" cy="20.6" r="6.4" fill="url(#brass)" stroke="#4e3218" stroke-width="1"/>
 <circle cx="48" cy="20.6" r="4.2" fill="url(#lapis)" stroke="#f2d78e" stroke-width=".7"/>
 ${repeat(8, (i) => `<path transform="translate(48 20.6) rotate(${i * 45})" d="M0 -5.2V-7.2" stroke="#ffe9a0" stroke-width="1"/>`)}
 <circle cx="48" cy="20.6" r="1.4" fill="url(#sunGold)"/>
 <rect x="8" y="31" width="80" height="10" fill="url(#marbleCool)" stroke="#18263a" stroke-width="1.7"/>
 <path d="M9 34.8H87" stroke="url(#lapis)" stroke-width="3"/>
 <path d="M9 34.8H87" stroke="url(#brass)" stroke-width=".7"/>
 ${repeat(13, (i) => `<circle cx="${13 + i * 5.8}" cy="36.6" r=".85" fill="#f2d081" opacity=".9"/>`)}
 <path d="M32 83V38Q32 28 48 26Q64 28 64 38V83Z" fill="url(#marble)" stroke="#152237" stroke-width="2"/>
 <path d="M36 82V39Q36 32 48 30Q60 32 60 39V82Z" fill="url(#doorVoid)" stroke="#1c2d49" stroke-width="1.4"/>
 <path d="M39 82V40Q39 35 48 33.7Q57 35 57 40V82" fill="none" stroke="url(#brass)" stroke-width=".9" opacity=".8"/>
 <g>${[13, 72].map((x) => `<path d="M${x} 42H${x + 9}V82H${x}Z" fill="url(#marble)" stroke="#172437" stroke-width="1.45"/><path d="M${x + 3.2} 46V78M${x + 6} 46V78" stroke="#8e8b8a" stroke-width=".75" opacity=".7"/><path d="M${x - 1.2} 42.5H${x + 10.2}L${x + 8.1} 37H${x + 0.6}Z" fill="url(#brass)" stroke="#4f3317" stroke-width=".9"/><path d="M${x - 1.7} 81.5H${x + 10.7}L${x + 11.7} 86H${x - 2.7}Z" fill="url(#brass)" stroke="#4f3317" stroke-width=".9"/><path d="M${x + 1.3} 47.5H${x + 7.8}" stroke="url(#brass)" stroke-width="1"/>`).join("")}</g>
 <path d="M25 40H31V60L28 65 25 60Z" fill="url(#curtain)" stroke="#091a3e" stroke-width="1"/>
 <path d="M65 40H71V60L68 65 65 60Z" fill="url(#curtain)" stroke="#091a3e" stroke-width="1"/>
 <path d="M27.1 42V59M28.5 42V61M67.1 42V59M68.5 42V61" stroke="#8eb5e5" stroke-width=".55" opacity=".56"/>
 <path d="M25 60L28 65 31 60M65 60L68 65 71 60" fill="none" stroke="url(#brass)" stroke-width="1.2"/>
 <circle cx="48" cy="27.1" r="3.7" fill="url(#brass)" stroke="#543617" stroke-width=".75"/>
 ${repeat(8, (i) => `<path transform="translate(48 27.1) rotate(${i * 45})" d="M0 -4.2V-5.8" stroke="#ffe8a0" stroke-width=".8"/>`)}
 <circle cx="48" cy="27.1" r="1.5" fill="url(#lapis)" stroke="#f6df9b" stroke-width=".45"/>
 <path d="M23 82H73L79 88H17Z" fill="url(#marble)" stroke="#152236" stroke-width="1.8"/>
 <path d="M19 85.3H77M22 82.8H74" stroke="#fff7e5" stroke-width=".75" opacity=".7"/>
 <path d="M20 88H76L83 91H13Z" fill="url(#marbleCool)" stroke="#152236" stroke-width="1.5"/>
 <path d="M14 90.3H81" stroke="url(#brass)" stroke-width=".9"/>
</g>`

const urns = [3, 81]
    .map(
        (x) => `<g transform="translate(${x} 66)">
 <path d="M1 16H11L12.5 21H-.5Z" fill="url(#marbleCool)" stroke="#17263b" stroke-width="1"/>
 <path d="M2 8H10L9 16H3Z" fill="url(#brass)" stroke="#4e3218" stroke-width=".9"/>
 <ellipse cx="6" cy="5.1" rx="7.2" ry="5.6" fill="url(#lapis)" stroke="#f1cf79" stroke-width="1.2"/>
 <path d="M0 6.2Q6 9.3 12 6.2" fill="none" stroke="url(#brass)" stroke-width="1.2"/>
 <circle cx="6" cy="4.5" r="1.8" fill="url(#goldBox)" stroke="#68431b" stroke-width=".4"/>
 <path d="M3.4 3.6Q4.2 1.7 5.5 2.1" fill="none" stroke="#d8f0ff" stroke-width=".8" opacity=".8"/>
 <path d="M-1 0H13L11 2H1Z" fill="url(#brass)" stroke="#4e3218" stroke-width=".8"/>
 </g>`,
    )
    .join("")

const mugSign = `<g>
 <path d="M0 -12V-22" stroke="url(#brass)" stroke-width="1.8"/>
 <circle cy="-24.5" r="2.6" fill="url(#brass)" stroke="#533518" stroke-width=".7"/>
 <circle cy="-10" r="12.2" fill="url(#brass)" stroke="#412812" stroke-width="1.6"/>
 <circle cy="-10" r="9.6" fill="url(#lapis)" stroke="#f6dc94" stroke-width="1"/>
 ${repeat(12, (i) => `<path transform="translate(0 -10) rotate(${i * 30})" d="M0 -11V-13.4" stroke="#ffe9a1" stroke-width=".8"/>`)}
 <path d="M-4.6 -15.5H1.8V-5H-4.6Z" fill="url(#goldBox)" stroke="#4d3418" stroke-width=".9"/>
 <path d="M1.8 -14Q7.6 -13.2 6.6 -9.6Q6 -7 1.8 -7.6" fill="none" stroke="url(#goldBox)" stroke-width="1.7"/>
 <path d="M-4 -10.3H1.2M-1.5 -13.5V-6.3" stroke="#fff2bd" stroke-width=".7" opacity=".8"/>
 <path d="M-5.4 -15.2Q-4.7 -19.2 -1.2 -17.4Q0 -20.5 3.3 -17.7Q6.4 -17.4 4.3 -14.8Z" fill="#fffdf0" stroke="#7e8078" stroke-width=".65"/>
 <path d="M-1.2 -17.4Q-1 -15.8 .2 -15.5" fill="none" stroke="#c8c7ae" stroke-width=".6"/>
</g>`

const chestBox = `<g>
 <rect x="50" y="57" width="24" height="17" rx="8" fill="#07132b"/>
 <path d="M8 45H66L68 47V59L64 63H10L6 59V47Z" fill="url(#goldBox)" stroke="#33200f" stroke-width="2"/>
 <path d="M12 46H62L64 48V58L61 60H13L10 58V48Z" fill="url(#enamel)" stroke="#f3d180" stroke-width="1.25"/>
 <path d="M14 48H60V57.5H14Z" fill="none" stroke="#7db2ec" stroke-width=".6" opacity=".45"/>
 <path d="M9 47V59M65 47V59" stroke="#643d1c" stroke-width="1.5"/>
 <path d="M10 48V58M64 48V58" stroke="#ffe9a1" stroke-width=".75" opacity=".85"/>
 <g transform="translate(37 53.2)">
  <circle r="5.9" fill="url(#brass)" stroke="#4c3014" stroke-width="1"/>
  <circle r="4.5" fill="url(#sunGold)" stroke="#805324" stroke-width=".7"/>
  ${repeat(12, (i) => `<path transform="rotate(${i * 30})" d="M0 -4.8V-7.1" stroke="#ffe7a0" stroke-width=".85" opacity=".95"/>`)}
  <circle cy="-1" r="1.9" fill="#301c11"/><path d="M0 -1L1.6 3H-1.6Z" fill="#301c11"/>
 </g>
 ${[15, 59].map((x) => `<circle cx="${x}" cy="50" r="1.4" fill="#fff0b1" stroke="#795120" stroke-width=".5"/><circle cx="${x}" cy="56.4" r="1.4" fill="#fff0b1" stroke="#795120" stroke-width=".5"/>`).join("")}
 ${repeat(10, (i) => `<circle cx="${18 + i * 4.2}" cy="61.1" r=".85" fill="#5e3a18"/>`)}
 <path d="M13 43H14V46H13Z" fill="url(#brass)" stroke="#4e3117" stroke-width=".5"/>
 <path d="M60 43H61V46H60Z" fill="url(#brass)" stroke="#4e3117" stroke-width=".5"/>
</g>`

const chestLid = `<g>
 <path d="M5.5 43.2V36Q7.6 27 21 23.8Q37 19.8 53 23.8Q66.4 27 68.5 36V43.2Z" fill="url(#goldBox)" stroke="#31200f" stroke-width="2.2"/>
 <path d="M10.5 41V36.1Q12.6 29.2 23.4 26.6Q37 23.3 50.6 26.6Q61.4 29.2 63.5 36.1V41Z" fill="url(#enamel)" stroke="#f4d281" stroke-width="1.2"/>
 <path d="M14.2 40V36Q16 31.2 24.6 28.7Q37 25.5 49.4 28.7Q58 31.2 59.8 36V40" fill="none" stroke="#7bb0ea" stroke-width=".7" opacity=".55"/>
 <path d="M18.6 42V27M55.4 42V27" stroke="#5c3919" stroke-width="2.1"/>
 <path d="M19.8 41.6V27.4M54.2 41.6V27.4" stroke="url(#brass)" stroke-width="1.45"/>
 ${[22, 58].map((x) => `<circle cx="${x}" cy="34" r="1.35" fill="#fff0af" stroke="#70471e" stroke-width=".5"/><circle cx="${x}" cy="39.3" r="1.15" fill="#fff0af" stroke="#70471e" stroke-width=".45"/>`).join("")}
 <g transform="translate(37 33.3)">
  <circle r="5.9" fill="url(#brass)" stroke="#4d3115" stroke-width="1"/>
  <circle r="4.5" fill="url(#sunGold)" stroke="#7e5124" stroke-width=".7"/>
  ${repeat(12, (i) => `<path transform="rotate(${i * 30})" d="M0 -4.8V-7.5" stroke="#ffe7a1" stroke-width=".95"/>`)}
  <circle r="2.1" fill="url(#sunCore)"/><circle r=".9" fill="#fffbe3"/>
 </g>
 <path d="M33.6 20.8L37 16.3 40.4 20.8 37 24.2Z" fill="url(#sunGold)" stroke="#5a3a19" stroke-width=".95"/>
 <circle cx="37" cy="15.3" r="1.5" fill="#fff2af" stroke="#785020" stroke-width=".55"/>
 <path d="M5.8 40.2H68.2V43.2H5.8Z" fill="url(#brass)" stroke="#4c3117" stroke-width="1.25"/>
 <path d="M7.3 41.4H66.7" stroke="#fff5c7" stroke-width=".7" opacity=".9"/>
</g>`

const sign = `<g transform="translate(21 48)">
 ${mugSign}
</g>`

export function establishments() {
    return paint(celestialTemple.interactives, {
        materials: materials + local,
        trim: "#e5be6c",
        accessories: urns,
        counter: `${shopCounter}`,
        wares: shopWares,
        shop: shopFacade,
        merchant: shopMerchant,
        tool: "",
        gesture: (_merchant, _tool, angle, active) => {
            const s = Math.sin(angle),
                c = Math.cos(angle),
                bob = s * (active ? 1.55 : 0.95),
                tiltDeg = c * (active ? 8.4 : 4.1) + s * (active ? 1.9 : 0.8),
                tilt = (tiltDeg * Math.PI) / 180,
                ax = 68,
                ay = 38.6,
                half = 13.4,
                lx = ax - half * Math.cos(tilt),
                ly = ay - half * Math.sin(tilt),
                rx = ax + half * Math.cos(tilt),
                ry = ay + half * Math.sin(tilt),
                drop = 12.6
            const pan = (x: number, y: number, side: number) =>
                `<path d="M${(x - side * 5.4).toFixed(2)} ${y.toFixed(2)}H${(x + side * 5.4).toFixed(2)}L${(x + side * 3.5).toFixed(2)} ${(y + 3.2).toFixed(2)}H${(x - side * 3.5).toFixed(2)}Z" fill="url(#brass)" stroke="#503316" stroke-width="1.1"/>
                 <path d="M${(x - side * 4.7).toFixed(2)} ${(y + 0.65).toFixed(2)}H${(x + side * 4.7).toFixed(2)}" stroke="#fff3ba" stroke-width=".55" opacity=".9"/>`
            return `<g transform="translate(0 ${bob.toFixed(3)})">
 ${shopMerchant}
 <g transform="translate(${(Math.sin(angle) * 0.5).toFixed(2)} 0)">
  <path d="M${ax} 48.8V${ay}M${ax} ${ay}V${(ay + 21).toFixed(2)}" stroke="#5d3a17" stroke-width="2.5"/>
  <path d="M${ax} 48.8V${(ay + 21).toFixed(2)}" stroke="url(#brass)" stroke-width="1.25"/>
  <path d="M${(ax - 4).toFixed(2)} ${(ay + 21).toFixed(2)}H${(ax + 4).toFixed(2)}L${ax} ${(ay + 18).toFixed(2)}Z" fill="url(#brass)" stroke="#4e3116" stroke-width=".75"/>
  <path d="M${lx.toFixed(2)} ${ly.toFixed(2)}L${(lx - 5.2).toFixed(2)} ${(ly + drop).toFixed(2)}M${lx.toFixed(2)} ${ly.toFixed(2)}L${(lx + 5.2).toFixed(2)} ${(ly + drop).toFixed(2)}" stroke="#f2ce7a" stroke-width=".65" opacity=".95"/>
  <path d="M${rx.toFixed(2)} ${ry.toFixed(2)}L${(rx - 5.2).toFixed(2)} ${(ry + drop).toFixed(2)}M${rx.toFixed(2)} ${ry.toFixed(2)}L${(rx + 5.2).toFixed(2)} ${(ry + drop).toFixed(2)}" stroke="#f2ce7a" stroke-width=".65" opacity=".95"/>
  <path d="M${lx} ${ly}L${rx} ${ry}" stroke="#5b3818" stroke-width="2.7"/>
  <path d="M${lx} ${ly}L${rx} ${ry}" stroke="#ffda71" stroke-width="1.55"/>
  <circle cx="${ax}" cy="${ay}" r="2.3" fill="url(#sunGold)" stroke="#583718" stroke-width=".75"/>
  ${pan(lx, ly + drop, -1)}${pan(rx, ry + drop, 1)}
  ${active ? `<circle cx="${ax}" cy="${(ay - 2.6).toFixed(2)}" r="7.3" fill="url(#coinGlow)" opacity=".8"/><path d="M${ax - 6.6} ${ay - 10.3}V${ay - 12.4}M${ax + 6.8} ${ay - 10}V${ay - 12.1}" stroke="#fff6cd" stroke-width=".9"/>` : ""}
 </g>
 ${active ? `<g opacity=".95"><path d="M8 68.1H88" stroke="#ffe69a" stroke-width="4"/><path d="M9 68.1H87" stroke="#fffbe6" stroke-width="1.2"/><circle cx="12.4" cy="65.8" r="1.4" fill="url(#coinGlow)"/><circle cx="15.8" cy="66.3" r=".7" fill="#fff5ca"/></g>` : ""}
</g>`
        },
        tavern: tavernPavilion,
        ambient: (t) => `<ellipse cx="48" cy="60" rx="20.5" ry="21.5" fill="url(#portalLight)" opacity="${(0.38 + 0.08 * t).toFixed(3)}"/>`,
        entrance: (light, angle, active) => {
            const s = Math.sin(angle),
                c = Math.cos(angle),
                fold = 1 + s * (active ? 0.07 : 0.035),
                signAngle = c * (active ? 8.4 : 3.8) + s * (active ? 2.2 : 1.2)
            return `${light}
 <g transform="translate(48 39.2) scale(1 ${fold.toFixed(4)}) translate(-48 -39.2)">
  <path d="M16 39.2H80V43.8Q69 51.6 48 45.7Q27 51.6 16 43.8Z" fill="url(#curtain)" stroke="#081735" stroke-width="1.2"/>
  <path d="M18 41.1Q29 46.6 40 43.1Q36 46.9 47.8 46.7Q59 47.2 56 43.1Q68 46.6 78 41" fill="none" stroke="#8db7e9" stroke-width=".7" opacity=".62"/>
  <path d="M25 43.3Q34 46.8 42 44.9M71 43.3Q62 46.8 54 44.9" fill="none" stroke="#081938" stroke-width=".85" opacity=".65"/>
  ${repeat(13, (i) => `<circle cx="${18 + i * 5}" cy="${43.4 + 2.2 * Math.sin((i / 12) * Math.PI)}" r=".72" fill="#f6d684" opacity=".92"/>`)}
  <g transform="translate(48 46)"><circle cy="1.6" r="1.45" fill="url(#brass)" stroke="#573816" stroke-width=".5"/><path d="M-1.4 3H1.4L2 8.2Q0 9.8 -1.5 8.9Q-2 7.8 -2 6.7Z" fill="url(#lapis)" stroke="#f2cc77" stroke-width=".5"/></g>
 </g>
 <g transform="rotate(${signAngle.toFixed(2)} 21 26)">${sign}</g>
 ${
     active
         ? `<g>
  <path d="M34.3 81V38.8Q34.3 30.4 48 28.2Q61.7 30.4 61.7 38.8V81" fill="url(#portalLight)" opacity=".58"/>
  <path d="M34.3 81V38.8Q34.3 30.4 48 28.2Q61.7 30.4 61.7 38.8V81" fill="none" stroke="#ffe89b" stroke-width="3.2"/>
  <path d="M34.3 81V38.8Q34.3 30.4 48 28.2Q61.7 30.4 61.7 38.8V81" fill="none" stroke="#fffbe4" stroke-width="1.05"/>
  <path d="M40 51L48 59 56 51M40 60L48 68 56 60" fill="none" stroke="#fff4be" stroke-width="2.6" stroke-linecap="round" opacity=".86"/>
  <path d="M32.8 76H35.8M60.2 76H63.2" stroke="#fff3be" stroke-width="1"/>
 </g>`
         : ""
 }`
        },
        box: chestBox,
        lid: chestLid,
        slide: (lid, open) => {
            const o = Math.max(0, Math.min(1, open)),
                glow = Math.min(1, o * 1.6),
                angle = (o * Math.PI) / 2,
                lip = 31 + 12.2 * Math.cos(angle) - 14 * Math.sin(angle)
            return `<g opacity="${glow.toFixed(3)}">
  <path d="M17 42.8L22.4 34.5H51.6L57 42.8Z" fill="url(#chestLight)" opacity=".68"/>
  <circle cx="37" cy="37.6" r="${(3.3 + 0.4 * o).toFixed(2)}" fill="url(#chestLight)"/>
  <circle cx="37" cy="37.6" r="${(1.45 + 0.25 * o).toFixed(2)}" fill="#fffbe0"/>
  ${o > 0.58 ? `<path d="M37 30.8V33.8M29.8 33.5L32 35.5M44.2 33.5L42 35.5" stroke="#fff4bc" stroke-width=".95" stroke-linecap="round"/>` : ""}
 </g>
 <path d="M12 31L6 ${lip}H68L62 31Z" fill="url(#enamel)" stroke="#edc267" stroke-width="2"/>
 <g transform="translate(37 ${lip}) scale(1 ${1 - 0.44 * o}) translate(-37 -43.2)">
  ${lid}
 </g>
 ${[14, 52].map((x) => `<rect x="${x}" y="29" width="8" height="4" rx="1" fill="url(#goldBox)" stroke="#533012"/>`).join("")}`
        },
    })
}
