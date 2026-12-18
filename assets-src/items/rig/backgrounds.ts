import type { Category } from "./types.ts"

const haze = { component: "#345780", completed: "#cf003c", artifact: "#008993" }
export function background(category: Category) {
    return `<radialGradient id="sky" cx="53%" cy="48%" r="63%"><stop stop-color="${haze[category]}"/><stop offset="1" stop-color="#090515"/></radialGradient>
    <rect width="100" height="100" fill="url(#sky)"/>
    <path fill="${haze[category]}" opacity=".55" d="M0 70L80 0 42 45 100 19 0 90 55 40ZM20 100L100 43 56 81 86 68Z"/>`
}
