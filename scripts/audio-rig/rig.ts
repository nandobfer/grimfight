import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, copyFileSync, mkdtempSync } from "node:fs"
import { basename, join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { audioPaths, sounds } from "../../src/game/systems/Audio/AudioCatalog.ts"

const mode = process.argv[2]
const packages = [...new Set(audioPaths.map(path => path.split("/")[1]))]
const selected = process.argv[3] ?? "piloto-01"
if (!packages.includes(selected)) throw Error(`Unknown package: ${selected}`)
for (const pack of mode === "check" ? packages : [selected]) processPack(pack)

function processPack(pack: string) {
    const source = `assets-src/audio/packages/${pack}`
    const dest = `public/assets/audio/${pack}`
    let hashes = JSON.parse(readFileSync(`${source}/sources.json`, "utf8"))
    const names = audioPaths.filter((p) => p.startsWith(`audio/${pack}/`)).map((p) => basename(p, ".mp3"))
    function verify(folder: string, raw: boolean) {
        if (pack === "piloto-01" && names.length !== 45) throw Error("Pilot coverage")
        if (new Set(names).size !== names.length || Object.keys(hashes).length !== names.length) throw Error(`Coverage: ${pack}`)
        for (const ext of raw ? ["wav", "mp3"] : ["mp3"]) {
            if (readdirSync(folder).filter((f) => f.endsWith("." + ext)).length !== names.length) throw Error(`Unexpected ${ext} inventory`)
            for (const name of names) {
                const path = join(folder, `${name}.${ext}`)
                if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hashes[name]?.[ext]) throw Error(`Divergent: ${path}`)
            }
        }
    }
    if (mode === "check") {
        verify(dest, false)
        console.log(`${names.length}/${names.length} ${pack}`)
        return
    }
    const root = process.env.SFX_SOURCE
    if (!root || !process.env.SFX_VSCO) throw Error("Set SFX_SOURCE and SFX_VSCO")
    const folder = process.env.SFX_MASTERS ?? join(root, "masters")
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
    if (pack === "combate-universal-01") {
        if(mode!=="generate" && mode!=="import") throw Error("Invalid mode")
        const output=mode==="generate"?mkdtempSync(join(tmpdir(),"grim-combat-")):process.env.SFX_COMBAT
        if(!output) throw Error("Set SFX_COMBAT to the generated directory")
        console.log(output)
        const combat=Object.entries(sounds).filter(([,s])=>s.pack===pack)
        const spec=JSON.stringify(Object.fromEntries(combat.map(([key,s])=>[key,s.duration])))
        run(`${source}/forja.py`,output,spec,mode)
        run("scripts/audio-rig/measure.py",output,output)
        if(mode==="import"){
            mkdirSync(dest,{recursive:true})
            for(const [,s] of combat) for(const file of s.files) copyFileSync(join(output,basename(file)),`public/assets/${file}`)
            for(const name of ["sources.json","conferencia.json"]) copyFileSync(join(output,name),join(source,name))
            // The import replaced the manifest.
            hashes = JSON.parse(readFileSync(`${source}/sources.json`, "utf8"))
        }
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
    console.log(`${names.length}/${names.length} ${pack}`)
}
