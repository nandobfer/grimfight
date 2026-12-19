import { fire, gradients } from "./fire.ts"
import type { FxPalette } from "../../../scripts/fx-rig/compose.ts"

export const lava = { ...fire, basalt: "#301728", crust: "#661821", molten: "#ff430d" }
export const lavaDefs = (p: FxPalette) =>
    gradients(p) +
    `
<linearGradient id="melt" x2="0" y2="1">
 <stop stop-color="${p.crust}"/><stop offset=".2" stop-color="${p.molten}"/>
 <stop offset=".44" stop-color="${p.gold}"/><stop offset=".62" stop-color="${p.sun}"/>
 <stop offset=".84" stop-color="${p.red}"/><stop offset="1" stop-color="${p.basalt}"/>
</linearGradient>`

export function shard(x: number, y: number, size: number, angle: number) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})">
    <path fill="${lava.molten}" d="M-1 -.2L-.4 -.8 .85 -.55 1 .4 .2 .76 -.6 .5Z"/>
    <path fill="${lava.basalt}" d="M-.88 -.2L-.4 -.65 .62 -.46 .08 -.12 .7 -.26 .92 .34 .2 .7 -.52 .46Z"/>
    <path fill="${lava.gold}" d="M-.94 -.25L-.42 -.78 .52 -.61 -.36 -.54Z"/></g>`
}

export function drop(age: number) {
    return `<ellipse rx="2.6" ry="2" fill="url(#halo)" opacity=".7"/>
    <path d="M-2 0Q.1 -1.4 .76 -.6C1.7 .38 .45 1.6 -2 0" fill="${age > 0.72 ? lava.red : lava.orange}"/>
    <ellipse rx=".78" ry=".45" fill="${age > 0.64 ? lava.sun : lava.hot}"/>`
}
