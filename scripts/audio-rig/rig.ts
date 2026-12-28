import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, copyFileSync, mkdtempSync } from "node:fs"
import { basename, join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { audioPaths } from "../../src/game/systems/Audio/AudioCatalog.ts"
import { commerceSounds } from "../../src/game/systems/Audio/CommerceSounds.ts"

const mode = process.argv[2]
const packs = ["piloto-01", "comercio-18"]
const selected = process.argv[3]
if (selected && !packs.includes(selected)) throw Error("Unknown package")
for (const pack of selected ? [selected] : mode === "check" ? packs : [packs[0]]) processPack(pack)

function processPack(pack: string) {
    const pilot = pack === "piloto-01"
    const source = `assets-src/audio/packages/${pack}`
    const dest = `public/assets/audio/${pack}`
    const names = audioPaths.filter((p) => p.startsWith(`audio/${pack}/`)).map((p) => basename(p, ".mp3"))
    function verify(folder: string, raw: boolean, manifest = source) {
        const hashes = JSON.parse(readFileSync(`${manifest}/sources.json`, "utf8"))
        if (!names.length || new Set(names).size !== names.length || (pilot && names.length !== 45) || Object.keys(hashes).length !== names.length)
            throw Error(`${pack} coverage`)
        for (const ext of raw ? ["wav", "mp3"] : ["mp3"]) {
            if (readdirSync(folder).filter((f) => f.endsWith("." + ext)).length !== names.length) throw Error(`Unexpected ${ext} inventory`)
            for (const name of names) {
                const path = join(folder, `${name}.${ext}`)
                if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hashes[name][ext]) throw Error(`Divergent ${pack}: ${path}`)
            }
        }
    }
    if (mode !== "check") produce(pilot, source, dest, names, verify)
    if (mode !== "generate") verify(dest, false)
    console.log(`${names.length}/${names.length} ${pack}`)
}

function produce(pilot: boolean, source: string, dest: string, names: string[], verify: (dir: string, raw: boolean, manifest?: string) => void) {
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
    if (mode === "generate" || (!pilot && mode === "import")) {
        const output = join(mkdtempSync(join(tmpdir(), "grim-audio-")), "masters")
        console.log(output)
        run(`${source}/forja.py`, output, ...(pilot ? [] : [JSON.stringify(commerceSounds)]))
        const manifest = mode === "import" ? output : source
        verify(output, true, manifest)
        run("scripts/audio-rig/measure.py", manifest, output)
        if (mode === "import") {
            mkdirSync(dest, { recursive: true })
            for (const file of ["sources.json","conferencia.json"]) copyFileSync(join(output,file),join(source,file))
            for (const name of names) copyFileSync(`${output}/${name}.mp3`, `${dest}/${name}.mp3`)
        }
    } else if (mode === "import") {
        verify(folder, true)
        run("scripts/audio-rig/measure.py", source, folder)
        mkdirSync(dest, { recursive: true })
        for (const name of names) copyFileSync(`${folder}/${name}.mp3`, `${dest}/${name}.mp3`)
    } else throw Error("Invalid mode")
}
