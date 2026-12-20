import { adventureArt } from '../assets-src/arenas/dark-dungeon/adventure.ts'
import {basaltRelief} from '../assets-src/arenas/dark-dungeon/normals.ts'
import {normalPage} from './arena-rig/normals.ts'
import { dragonsLairArt } from '../assets-src/arenas/dragons-lair/lair.ts'
import { abyssalVoidArt } from '../assets-src/arenas/abyssal-void/void.ts'
import { necropolisArt } from '../assets-src/arenas/necropolis/necropolis.ts'
import { celestialTempleArt } from '../assets-src/arenas/celestial-temple/temple.ts'
import {themes} from '../src/game/systems/Arena/ArenaThemeRegistry.ts'
import {validatePieces} from '../src/game/systems/Arena/ArenaTheme.ts'
import {dungeonArt} from '../assets-src/arenas/dark-dungeon/interactives.ts'
import {infernalArt} from '../assets-src/arenas/infernal-throne/interactives.ts'
import {frozenArt} from '../assets-src/arenas/frozen-cathedral/interactives.ts'
import {forestArt} from '../assets-src/arenas/forgotten-forest/interactives.ts'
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
const sources={
    'dark-dungeon': {...base,...dungeonArt()},
    'infernal-throne': {...await palace(base),...infernalArt()},
    'frozen-cathedral': {...cathedral(),...frozenArt()},
    'forgotten-forest': {...forest(),...forestArt()},
    necropolis: necropolisArt(),
    'celestial-temple': celestialTempleArt(),
    'abyssal-void': abyssalVoidArt(),
    'dragons-lair': dragonsLairArt(),
}
for (const theme of themes) {
    const name=theme.id
    const pieces:Record<string,Buffer>=sources[name]
    for (let i = 0; i < 16; i++) pieces["dust" + i] ??= dust(i, name === "infernal-throne")
    for (let i = 0; i < 4; i++) pieces["crack" + i] ??= fracture(i)
    validatePieces(theme,key=>!!pieces[key])
    const { png, json, width, height } = await pack(name, pieces)
    const {frames}=JSON.parse(json)
    validatePieces(theme,(key,size)=>!!frames[key]&&(!size||frames[key].frame.w===size*2&&frames[key].frame.h===size*2))
    await output(`${dir}/${name}.png`, png)
    await output(`${dir}/${name}.json`, json)
    inventory.push({ name, width, height, rgba: width * height * 4, png: png.length, json: Buffer.byteLength(json),normal:name==='dark-dungeon'?await normals(name,png,json):undefined })
}
const name='dark-dungeon-adventure'
const {png,json,width,height}=await pack(name,await adventureArt(base))
await output(`${dir}/${name}.png`,png)
await output(`${dir}/${name}.json`,json)
inventory.push({name,width,height,rgba:width*height*4,png:png.length,json:Buffer.byteLength(json),normal:await normals(name,png,json)})
async function normals(name:string,png:Buffer,json:string){
 const data=await normalPage(png,json,basaltRelief)
 await output(`${dir}/${name}-normal.png`,data)
 return data.length
}
await output("docs/evidence/gri-109/inventory.json", JSON.stringify(inventory, null, 2) + "\n")
console.table(inventory)
