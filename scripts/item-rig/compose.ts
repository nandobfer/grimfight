import { background } from "../../assets-src/items/rig/backgrounds.ts"
import { frame } from "../../assets-src/items/rig/frames.ts"
import { materials } from "../../assets-src/items/rig/materials.ts"
import { lighting } from "../../assets-src/items/rig/lighting.ts"
import type { ItemRig } from "../../assets-src/items/rig/types.ts"

export function compose({ category, parts }: ItemRig, size: number) {
    const art = parts
        .map(
            ({ svg, x = 0, y = 0, angle = 0, scale = 1 }) =>
                `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g>`,
        )
        .join("")
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
        <defs>${materials}${lighting}<mask id="shadow" mask-type="alpha">${art}</mask></defs>
        ${background(category)}<g transform="translate(2 4)" filter="url(#blur)"><rect width="100" height="100" mask="url(#shadow)"/></g>
        ${art}${frame(category)}</svg>`
}
