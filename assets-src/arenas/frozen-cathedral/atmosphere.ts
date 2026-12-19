import { repeat, svg } from "../shared/art.ts"

export function snow(frame: number) {
  return svg(
    44,
    74,
    repeat(21, (i) => {
      const t = (frame / 16 + i * 0.618) % 1
      const x = 22 + 16 * Math.sin(i * 72) + 4 * Math.sin(2 * Math.PI * t + i)
      return `<circle cx="${x}" cy="${3 + t * (52 + (i % 17))}" r="${0.5 + (i % 3) * 0.28}" fill="#d3f6ff" opacity="${0.85 * Math.sin(t * Math.PI)}"/>`
    }),
  )
}

export function crystal(frame: number) {
  return svg(
    24,
    96,
    `<path d="M4 0H20V96H4Z" fill="#0d2038"/><path d="M6 0V96M18 0V96" stroke="#4c7a9d" stroke-width="2"/>
        ${repeat(9, (i) => {
          const pulse = 0.5 + 0.5 * Math.cos(2 * Math.PI * (frame / 16 - i / 9))
          return `<g transform="translate(${i % 2 ? 15 : 9} ${13 + i * 9}) rotate(${i % 2 ? 21 : -17}) scale(1 ${0.55 + (i % 3) * 0.16})">
            <path d="M-6 -6L0 -17 6 -4 4 12 -4 9Z" fill="#24476b" stroke="#14253d"/>
            <path d="M0 -17L-1 -3 -4 9 -6 -6Z" fill="#72aac5"/><path d="M0 -17L6 -4 -1 -3Z" fill="#c4faff"/>
            <path d="M-6 -6L0 -17 6 -4 4 12Z" fill="#52efff" opacity="${pulse ** 4 * 0.78}"/></g>`
        })}`,
  )
}

// Half resolution for diffuse light; display size is shared with the facade.
export function rays(frame: number) {
  const t = (frame * Math.PI) / 8
  return svg(
    89,
    38.5,
    `<defs><linearGradient id="beam" x2="0" y2="1"><stop stop-color="#80edff" stop-opacity=".3"/><stop offset="1" stop-color="#539eff" stop-opacity="0"/></linearGradient></defs>
        <g transform="translate(44.5 16.5) rotate(${5 * Math.sin(t)})" opacity="${0.7 + 0.3 * Math.cos(t)}">
        ${repeat(7, (i) => `<path transform="rotate(${(i - 3) * 14})" d="M-1 2L-4 23H3L1 2Z" fill="url(#beam)"/>`)}</g>`,
  )
}
