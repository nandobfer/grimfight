import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { itemPath } from "../src/game/systems/Items/ItemIconLayout.ts"
import { itemRigs } from "../assets-src/items/index.ts"
import { catalog } from "./item-rig/catalog.ts"
import { render } from "./item-rig/render.ts"
import { normalize } from "./item-rig/normalize.ts"
import { validate } from "./item-rig/validate.ts"

const check = process.argv.includes("--check")
const keys = catalog()
const legacy = "assets-src/items/legacy"
const inventory: Record<string, { sha256: string }> = JSON.parse(readFileSync(`${legacy}/inventory.json`, "utf8"))
for (const [key, rig] of Object.entries(itemRigs)) {
    if (keys.get(key) !== rig.category) throw Error(`Unknown item or category mismatch: ${key}`)
}
for (const [key] of keys) {
    try {
        const file = `${key}.png`
        const path = `public/assets/${itemPath(key)}`
        const source = inventory[file] || !itemRigs[key] ? readFileSync(`${legacy}/${file}`) : undefined
        if (source && createHash("sha256").update(source).digest("hex") !== inventory[file]?.sha256) throw Error("Original hash mismatch")
        const png = itemRigs[key] ? await render(itemRigs[key]) : await normalize(source!)
        if (check) await validate(png, existsSync(path) ? readFileSync(path) : undefined)
        else writeFileSync(path, png)
    } catch (error) {
        console.error(`${key}: ${error}`)
        process.exitCode = 1
    }
}
if (!process.exitCode) console.log(`${keys.size} item icons ${check ? "verified" : "generated"}`)
