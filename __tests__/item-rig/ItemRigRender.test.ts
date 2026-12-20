import { it } from "vitest"
import { readFileSync } from "node:fs"
import { itemRigs } from "../../assets-src/items/index.ts"
import { render } from "../../scripts/item-rig/render.ts"
import { validate } from "../../scripts/item-rig/validate.ts"

it.each(Object.keys(itemRigs))("renders %s reproducibly from its rig", async key => {
    const expected = await render(itemRigs[key])
    await validate(expected, await render(itemRigs[key]))
    await validate(expected, readFileSync(`public/assets/items/${key}.png`))
})
