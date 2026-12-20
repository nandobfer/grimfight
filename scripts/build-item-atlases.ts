import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { itemPath } from "../src/game/systems/Items/ItemIconLayout.ts"
import { itemRigs, healthpotion } from "../assets-src/items/index.ts"
import { catalog } from "./item-rig/catalog.ts"
import { render } from "./item-rig/render.ts"
import { validate } from "./item-rig/validate.ts"

const check = process.argv.includes("--check")
const keys = catalog()
for (const [key, rig] of Object.entries(itemRigs)) {
    if (keys.get(key) !== rig.category) throw Error(`Unknown item or category mismatch: ${key}`)
}
const icons = { ...itemRigs, healthpotion }
for (const key of [...keys.keys(), 'healthpotion'] as (keyof typeof icons)[]) {
    try {
        const path = `public/assets/${itemPath(key)}`
        if (!icons[key]) throw Error(`Missing item rig: ${key}`)
        const png = await render(icons[key])
        if (check) await validate(png, existsSync(path) ? readFileSync(path) : undefined)
        else writeFileSync(path, png)
    } catch (error) {
        console.error(`${key}: ${error}`)
        process.exitCode = 1
    }
}
if (!process.exitCode) console.log(`${Object.keys(icons).length} item icons ${check ? "verified" : "generated"}`)
