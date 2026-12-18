import type { Material } from "./materials.ts"
export function handle(metal: Material) {
    return `<rect x="-5" width="10" height="26" fill="url(#leather)" stroke="#110917" stroke-width="2"/>
    <path d="M-5 10L5 7M-5 16L5 13M-5 22L5 19" stroke="#211424" stroke-width="3"/>
    <path d="M-7 22H7L5 30 0 33 -5 30Z" fill="url(#${metal})" stroke="#100c1e" stroke-width="2"/>`
}
