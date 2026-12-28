import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, copyFileSync, mkdtempSync } from "node:fs"
import { basename, join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { audioPaths, sounds } from "../../src/game/systems/Audio/AudioCatalog.ts"

const source = "assets-src/audio/packages/piloto-01"
const dest = "public/assets/audio/piloto-01"
const hashes = JSON.parse(readFileSync(`${source}/sources.json`, "utf8"))
const names = audioPaths.filter((p) => p.startsWith("audio/piloto-01/")).map((p) => basename(p, ".mp3"))
function verify(folder: string, raw: boolean) {
    if (new Set(names).size !== 45 || names.length !== 45 || Object.keys(hashes).length !== 45) throw Error("Pilot coverage")
    for (const ext of raw ? ["wav", "mp3"] : ["mp3"]) {
        if (readdirSync(folder).filter((f) => f.endsWith("." + ext)).length !== names.length) throw Error(`Unexpected ${ext} inventory`)
        for (const name of names) {
            const path = join(folder, `${name}.${ext}`)
            if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hashes[name][ext]) throw Error(`Divergent V1: ${path}`)
        }
    }
}
const mode = process.argv[2]
import { dungeonPack } from "../../src/game/systems/Audio/DungeonAudioCatalog.ts"
const pack=process.argv[3]??"combate-universal-01"
if(pack!==dungeonPack && pack!=="combate-universal-01") throw Error("Unknown package")
const recipes=`assets-src/audio/packages/${pack}`
const published=`public/assets/audio/${pack}`
const combat=Object.entries(sounds).filter(([,s])=>s.pack===pack)
function checkCombat(pack:string){
    const recipes=`assets-src/audio/packages/${pack}`
    const published=`public/assets/audio/${pack}`
    const combat=Object.entries(sounds).filter(([,s])=>s.pack===pack)
    const manifest=JSON.parse(readFileSync(`${recipes}/sources.json`,"utf8"))
    const files=combat.flatMap(([,s])=>s.files)
    if(files.length!==Object.keys(manifest).length || files.length!==readdirSync(published).length) throw Error("Combat coverage")
    for(const file of files){
        const hash=createHash("sha256").update(readFileSync(`public/assets/${file}`)).digest("hex")
        if(hash!==manifest[basename(file,".mp3")]?.mp3) throw Error(file)
    }
    console.log(`${files.length}/${files.length} ${pack}`)
}
if (mode === "check") {verify(dest, false);checkCombat("combate-universal-01");checkCombat(dungeonPack)}
else {
    const root = process.env.SFX_SOURCE
    if (!root || !process.env.SFX_VSCO) throw Error("Set SFX_SOURCE and SFX_VSCO")
    const folder = join(root, "masters")
    const run = (file: string, ...args: string[]) =>
        execFileSync(
            "uv",
            [
                "run",
                "--offline",
                "--no-project",
                "--with",
                "numpy==2.5.5",
                "--with",
                "scipy==1.18.1",
                "--with",
                "soundfile==0.14.0",
                "--with",
                "imageio-ffmpeg==0.8.2",
                "python",
                "-B",
                file,
                ...args,
            ],
            { stdio: "inherit", env: { ...process.env, OPENBLAS_NUM_THREADS: "1", OMP_NUM_THREADS: "1" } },
        )
    if(process.argv.includes(pack)){
        if(mode!=="generate" && mode!=="import") throw Error("Invalid mode")
        const variable=pack===dungeonPack?"SFX_DUNGEON":"SFX_COMBAT"
        const output=mode==="generate"?mkdtempSync(join(tmpdir(),`grim-${pack}-`)):process.env[variable]
        if(!output) throw Error(`Set ${variable} to the generated directory`)
        console.log(output)
        const spec=JSON.stringify(Object.fromEntries(combat.map(([key,s])=>[key,s.duration])))
        run(`${recipes}/forja.py`,output,spec,mode)
        run("scripts/audio-rig/measure.py",output,output)
        if(mode==="import"){
            mkdirSync(published,{recursive:true})
            for(const [,s] of combat) for(const file of s.files) copyFileSync(join(output,basename(file)),`public/assets/${file}`)
            for(const name of ["sources.json","conferencia.json"]) copyFileSync(join(output,name),join(recipes,name))
            checkCombat(pack)
        }
        verify(dest,false)
    } else if (mode === "generate") {
        const output = join(mkdtempSync(join(tmpdir(), "grim-audio-")), "masters")
        console.log(output)
        run(`${source}/forja.py`, output)
        verify(output, true)
        run("scripts/audio-rig/measure.py", source, output)
    } else if (mode === "import") {
        verify(folder, true)
        run("scripts/audio-rig/measure.py", source, folder)
        mkdirSync(dest, { recursive: true })
        for (const name of names) copyFileSync(`${folder}/${name}.mp3`, `${dest}/${name}.mp3`)
    } else throw Error("Invalid mode")
}
console.log("45/45 piloto-01")
