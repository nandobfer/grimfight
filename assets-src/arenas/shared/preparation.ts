import sharp from "sharp"
import { readFile, writeFile } from "node:fs/promises"
import { courtyard } from "./courtyard.ts"

const path = "public/assets/ui/courtyard.png"
const data = await sharp(courtyard()).png().toBuffer()
if (process.argv.includes("--check")) {
    if (!data.equals(await readFile(path))) throw Error("Outdated courtyard")
} else await writeFile(path, data)
