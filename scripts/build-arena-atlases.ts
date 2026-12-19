import { mkdir, writeFile, readFile } from "node:fs/promises"
import { stones } from "../assets-src/arenas/dark-dungeon/stone.ts"
import { palace } from "../assets-src/arenas/infernal-throne/palace.ts"
import { dust, fracture } from "../assets-src/arenas/shared/art.ts"
import { pack } from "./arena-rig/pack.ts"
import { cathedral } from "../assets-src/arenas/frozen-cathedral/cathedral.ts"
import { forest } from "../assets-src/arenas/forgotten-forest/forest.ts"
const check = process.argv.includes("--check"),
    dir = "public/assets/arenas"
async function output(path: string, data: Buffer | string) {
    if (check) {
        if (!(await readFile(path)).equals(Buffer.from(data))) throw Error("Desatualizado: " + path)
    } else await writeFile(path, data)
}
if (!check) await mkdir(dir, { recursive: true })
const base = await stones(),
    inventory = []
for (const [name, pieces] of Object.entries({
    "dark-dungeon": base,
    "infernal-throne": await palace(base),
    "frozen-cathedral": cathedral(),
    "forgotten-forest": forest(),
})) {
    for (let i = 0; i < 16; i++) pieces["dust" + i] ??= dust(i, name === "infernal-throne")
    for (let i = 0; i < 4; i++) pieces["crack" + i] ??= fracture(i)
    const { png, json, width, height } = await pack(name, pieces)
    await output(`${dir}/${name}.png`, png)
    await output(`${dir}/${name}.json`, json)
    inventory.push({ name, width, height, rgba: width * height * 4, png: png.length, json: Buffer.byteLength(json) })
}
await output("docs/evidence/gri-109/inventory.json", JSON.stringify(inventory, null, 2) + "\n")
console.table(inventory)
