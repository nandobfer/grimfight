import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { itemRigs } from "../../assets-src/items/index.ts"
import { render } from "../../scripts/item-rig/render.ts"
import { normalize } from "../../scripts/item-rig/normalize.ts"
import { validate } from "../../scripts/item-rig/validate.ts"

it.each(["sword", "deathblade", "trinityforce"])("renders %s reproducibly from its rig", async key => {
    const expected = await render(itemRigs[key])
    await validate(expected, await render(itemRigs[key]))
    expect(expected.equals(await normalize(readFileSync(`assets-src/items/legacy/${key}.png`)))).toBe(false)
})
