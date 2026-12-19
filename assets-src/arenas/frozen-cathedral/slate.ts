import { repeat, svg } from "../shared/art.ts"

export function slate(i: number) {
  let state = i + 17
  const sample = (n: number) => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) % n
  const chip = 6 + sample(48)
  return svg(
    64,
    64,
    `<defs><linearGradient id="slate" x2=".3" y2="1">
        <stop stop-color="#303e4e"/><stop offset=".55" stop-color="#222d3c"/><stop offset="1" stop-color="#172233"/></linearGradient></defs>
        <rect width="64" height="64" fill="#080e18"/>
        <path d="M1 6L4 1H${chip}l3 2 3 -2H60L63 4V58L59 63H6L1 60Z" fill="url(#slate)"/>
        <path d="M1 57V6L4 1H${chip}l3 2 3 -2H60L63 4" stroke="#697d8e" stroke-width=".8" opacity=".6" fill="none"/>
        <g transform="rotate(${sample(40) - 20} 32 32)">${repeat(
          54,
          () =>
            `<path d="M${sample(84) - 15} ${sample(74) - 5}l${sample(10)} -3 12 1 9 -4 -12 7 -8 -1Z" fill="${sample(5) < 2 ? "#9fb9dc" : "#010510"}" opacity=".045"/>`,
        )}</g>
        ${repeat(530, () => `<path d="M${sample(127) / 2} ${sample(127) / 2}h${sample(5) / 2 + 0.4}" stroke="${sample(7) < 3 ? "#acc7da" : "#050711"}" stroke-width=".6" opacity=".12"/>`)}
        <rect width="64" height="64" fill="#070916" opacity="${0.12 + sample(9) * 0.012}"/>`,
  )
}

export const wear = svg(
  64,
  64,
  repeat(38, (i) => `<path d="M${7 + ((i * 37) % 49)} ${5 + ((i * i) % 51)}l${1 + (i % 5)} -1 -2 2Z" fill="#a1c3df" opacity=".12"/>`),
)

export function fracture(i: number) {
  const line = `M2 43l8 -5 4 1 3 -7 ${5 + i * 2} -2 4 -8 8 -3 5 -7M17 32l-2 -5 2 -4M${26 + i * 2} 22l7 2 4 -2`
  return svg(
    64,
    64,
    `<g transform="rotate(${90 * i} 32 32)" fill="none" stroke-linejoin="bevel">
        <path d="${line}" stroke="#070f1c" stroke-width="2.1"/>
        <path d="${line}" stroke="#7bc7e8" opacity=".52" stroke-width=".75" transform="translate(0 1)"/></g>`,
  )
}
