import { bestiaryPack, bestiarySounds } from "../../src/game/systems/Audio/BestiaryAudioCatalog.ts"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, copyFileSync, mkdtempSync } from "node:fs"
import { basename, join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { audioPaths, sounds } from "../../src/game/systems/Audio/AudioCatalog.ts"
import { commerceSounds } from "../../src/game/systems/Audio/CommerceSounds.ts"

const mode = process.argv[2]
const packs = ["piloto-01", "comercio-18", bestiaryPack]
const combatPack = "combate-universal-01"
const combat = Object.entries(sounds).filter(([, s]) => s.pack === combatPack)
const selected = process.argv[3]
if (selected && !packs.includes(selected) && selected !== combatPack) throw Error("Unknown package")
if (selected === combatPack) {
    if (mode === "check") checkCombat()
    else produceCombat()
} else {
    for (const pack of selected ? [selected] : mode === "check" ? packs : [packs[0]]) processPack(pack)
    if (!selected && mode === "check") checkCombat()
}

function packNames(pack: string) {
    return audioPaths.filter((p) => p.startsWith(`audio/${pack}/`)).map((p) => basename(p, ".mp3"))
}

function verify(pack: string, folder: string, raw: boolean, manifest = `assets-src/audio/packages/${pack}`) {
    const names = packNames(pack)
    const hashes = JSON.parse(readFileSync(`${manifest}/sources.json`, "utf8"))
    if (!names.length || new Set(names).size !== names.length || (pack === "piloto-01" && names.length !== 45) || Object.keys(hashes).length !== names.length)
        throw Error(`${pack} coverage`)
    for (const ext of raw ? ["wav", "mp3"] : ["mp3"]) {
        if (readdirSync(folder).filter((f) => f.endsWith("." + ext)).length !== names.length) throw Error(`Unexpected ${ext} inventory`)
        for (const name of names) {
            const path = join(folder, `${name}.${ext}`)
            if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hashes[name][ext]) throw Error(`Divergent ${pack}: ${path}`)
        }
    }
}

function processPack(pack: string) {
    if (mode !== "check") produce(pack)
    if (mode !== "generate") verify(pack, `public/assets/audio/${pack}`, false)
    console.log(`${packNames(pack).length}/${packNames(pack).length} ${pack}`)
}

function checkCombat() {
    const published = `public/assets/audio/${combatPack}`
    const manifest = JSON.parse(readFileSync(`assets-src/audio/packages/${combatPack}/sources.json`, "utf8"))
    const files = combat.flatMap(([, s]) => s.files)
    if (files.length !== Object.keys(manifest).length || files.length !== readdirSync(published).length) throw Error("Combat coverage")
    for (const file of files) {
        const hash = createHash("sha256").update(readFileSync(`public/assets/${file}`)).digest("hex")
        if (hash !== manifest[basename(file, ".mp3")]?.mp3) throw Error(file)
    }
    console.log(`${files.length}/${files.length} ${combatPack}`)
}

function sourceRoot() {
    const root = process.env.SFX_SOURCE
    if (!root || !process.env.SFX_VSCO) throw Error("Set SFX_SOURCE and SFX_VSCO")
    return root
}

function run(file: string, ...args: string[]) {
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
}

function produceCombat() {
    sourceRoot()
    if (mode !== "generate" && mode !== "import") throw Error("Invalid mode")
    const recipes = `assets-src/audio/packages/${combatPack}`
    const published = `public/assets/audio/${combatPack}`
    const output = mode === "generate" ? mkdtempSync(join(tmpdir(), "grim-combat-")) : process.env.SFX_COMBAT
    if (!output) throw Error("Set SFX_COMBAT to the generated directory")
    console.log(output)
    const spec = JSON.stringify(Object.fromEntries(combat.map(([key, s]) => [key, s.duration])))
    run(`${recipes}/forja.py`, output, spec, mode)
    run("scripts/audio-rig/measure.py", output, output)
    if (mode === "import") {
        mkdirSync(published, { recursive: true })
        for (const [, s] of combat) for (const file of s.files) copyFileSync(join(output, basename(file)), `public/assets/${file}`)
        for (const name of ["sources.json", "conferencia.json"]) copyFileSync(join(output, name), join(recipes, name))
        checkCombat()
    }
    verify(packs[0], `public/assets/audio/${packs[0]}`, false)
}

function produce(pack: string) {
    const pilot = pack === "piloto-01"
    const source = `assets-src/audio/packages/${pack}`
    const dest = `public/assets/audio/${pack}`
    const names = packNames(pack)
    const folder = join(sourceRoot(), "masters")
    if (mode === "generate" || (!pilot && mode === "import")) {
        const output = join(mkdtempSync(join(tmpdir(), "grim-audio-")), "masters")
        console.log(output)
        const catalog = pack === bestiaryPack ? bestiarySounds : commerceSounds
        run(`${source}/forja.py`, output, ...(pilot ? [] : [JSON.stringify(catalog)]))
        const manifest = mode === "import" ? output : source
        verify(pack, output, true, manifest)
        run("scripts/audio-rig/measure.py", manifest, output)
        if (mode === "import") {
            mkdirSync(dest, { recursive: true })
            for (const file of ["sources.json", "conferencia.json"]) copyFileSync(join(output, file), join(source, file))
            for (const name of names) copyFileSync(`${output}/${name}.mp3`, `${dest}/${name}.mp3`)
        }
    } else if (mode === "import") {
        verify(pack, folder, true)
        run("scripts/audio-rig/measure.py", source, folder)
        mkdirSync(dest, { recursive: true })
        for (const name of names) copyFileSync(`${folder}/${name}.mp3`, `${dest}/${name}.mp3`)
    } else throw Error("Invalid mode")
}
