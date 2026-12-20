import { svg } from '../arenas/shared/art.ts'
import { standard } from '../arenas/shared/courtyard.ts'

export function icon(maskable: boolean) {
    return svg(512,512,`<defs><radialGradient id="ember"><stop stop-color="#a3401b"/><stop offset=".65" stop-color="#371122"/><stop offset="1" stop-color="#0b0712"/></radialGradient></defs>
        <rect width="512" height="512" fill="url(#ember)"/>
        <g transform="translate(256 256) scale(${maskable ? 3.6 : 4.9}) translate(-45 -50)">${standard()}</g>`)
}
