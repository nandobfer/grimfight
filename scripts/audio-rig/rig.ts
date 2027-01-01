import { legionSounds, legionPack } from "../../src/game/systems/Audio/FallenLegionAudioCatalog.ts"
import { lairPack } from "../../src/game/systems/Audio/DragonsLairCatalog.ts"
import { physicalPack } from "../../src/game/systems/Audio/PhysicalHeroAudioCatalog.ts"
import { templePack } from "../../src/game/systems/Audio/TempleAbyssAudioCatalog.ts"
import { explorationPack, explorationSounds } from "../../src/game/systems/Audio/ExplorationAudioCatalog.ts"
import { artifactPack, artifactSounds } from "../../src/game/systems/Audio/ArtifactAudioCatalog.ts"
import { underworldPack } from "../../src/game/systems/Audio/InfernoNecropolisCatalog.ts"
import { traitPack, traitSounds } from "../../src/game/systems/Audio/TraitSounds.ts"
import { arcanePack, arcaneSounds } from "../../src/game/systems/Audio/ArcaneAudioCatalog.ts"
import { poisonPack } from "../../src/game/systems/Audio/PoisonAudioCatalog.ts"
import { forge } from "../../assets-src/audio/packages/bolor-263/forja.ts"
import { solarSounds, solarPack, heroPack, heroSounds, godricSounds } from "../../src/game/systems/Audio/HeroAbilityAudioCatalog.ts"
import { firePack } from "../../src/game/systems/Audio/FireAudioCatalog.ts"
import { bestiaryPack, bestiarySounds } from "../../src/game/systems/Audio/BestiaryAudioCatalog.ts"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { basename, join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { audioPaths, sounds, wildSounds } from "../../src/game/systems/Audio/AudioCatalog.ts"
import { commerceSounds } from "../../src/game/systems/Audio/CommerceSounds.ts"
import { icePack, iceSounds } from "../../src/game/systems/Audio/IceLightningSounds.ts"
import { forestPack } from "../../src/game/systems/Audio/FrostForestAudioCatalog.ts"
import { dungeonPack } from "../../src/game/systems/Audio/DungeonAudioCatalog.ts"

const mode = process.argv[2]
const combat = "combate-universal-01"
const commerce = "comercio-18"
const sweepModule = "src/game/systems/Audio/TailSweepSamples.ts"
const packs = new Set(Object.values(sounds).map(s => s.pack))
const selected = process.argv[3]
if (new Set(audioPaths).size !== audioPaths.length) throw Error("Duplicate sound path")
if (mode === "check" && !selected) {
    for (const folder of readdirSync("public/assets/audio")) {
        if (!packs.has(folder)) throw Error(`Unregistered audio: ${folder}`)
    }
}
for (const pack of selected ? [selected] : mode === "check" ? packs : ["piloto-01"]) {
    if (!packs.has(pack)) throw Error(`Unknown pack: ${pack}`)
    produce(pack)
}

function verify(pack: string, manifest: string, names: string[], folder: string, raw: boolean) {
    const hashes = JSON.parse(readFileSync(`${manifest}/sources.json`, "utf8"))
    const refs = JSON.parse(readFileSync(`${manifest}/conferencia.json`, "utf8"))
    if (pack === lairPack) {
        const digest = hashes["tail-sweep-burst-a"].mp3
        if (!readFileSync(sweepModule, "utf8").includes(`export const sweepMp3Sha256 = "${digest}"`))
            throw Error("Stale TailSweepSamples.ts: run pnpm audio:import covil-16")
    }
    if (pack === "piloto-01" && names.length !== 45) throw Error("Pilot coverage")
    if (!names.length || Object.keys(hashes).length !== names.length || (pack !== "piloto-01" && Object.keys(refs.mp3).length !== names.length)) throw Error(pack)
    for (const s of Object.values(sounds).filter(s => s.pack === pack)) {
        if (s.files.length < 3) throw Error(s.title)
        for (const file of s.files) {
            const ref = refs.mp3[basename(file,".mp3")]
            if (!file.startsWith(`audio/${pack}/`) || ref?.duration !== s.duration) throw Error(s.title)
            if (pack === "navegacao-01") {
                const sample = refs.samples[ref.material]
                if (sample?.license !== "CC0-1.0" || !sample.author || !sample.file || !/^[a-f0-9]{64}$/.test(sample.sha256))
                    throw Error(`Missing source: ${file}`)
                if (!(ref.edge >= 0 && ref.edge <= .01 && Number.isFinite(ref.dBTP) && ref.dBTP <= -.95)) throw Error(file)
            }
        }
    }
    for (const ext of raw ? ["wav", "mp3"] : ["mp3"]) {
        if (new Set(names.map(n => hashes[n][ext])).size !== names.length) throw Error("Duplicate variants")
        if (readdirSync(folder).filter((f) => f.endsWith("." + ext)).length !== names.length) throw Error(`Unexpected ${ext} inventory`)
        for (const name of names) {
            const path = join(folder, `${name}.${ext}`)
            if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hashes[name][ext]) throw Error(`Divergent ${pack}: ${path}`)
        }
    }
}
function produce(pack: string) {
    const source = `assets-src/audio/packages/${pack}`
    const dest = `public/assets/audio/${pack}`
    const names = audioPaths.filter((p) => p.startsWith(`audio/${pack}/`)).map((p) => basename(p, ".mp3"))
    if (mode === "check") verify(pack, source, names, dest, false)
    else if(pack==="bolor-263" && mode==="generate") forge(dest,source)
    else render(pack, source, names, dest)
    console.log(`${names.length}/${names.length} ${pack}`)
}

function render(pack: string, source: string, names: string[], dest: string) {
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
    const strict = pack === "navegacao-01" ? ["--strict"] : []
    if (pack === lairPack || pack === forestPack || pack === templePack || pack === combat || pack === dungeonPack || pack === firePack || pack === poisonPack || pack === underworldPack || pack === physicalPack) renderCombat(pack, source, dest, run)
    else if (pack === explorationPack) renderCatalog(pack, explorationSounds, source, names, dest, run)
    else if (pack === artifactPack) renderCatalog(pack, artifactSounds, source, names, dest, run)
    else if (pack === traitPack) renderCatalog(pack, traitSounds, source, names, dest, run)
    else if (pack === icePack) renderCatalog(pack, iceSounds, source, names, dest, run)
    else if (pack === arcanePack) renderCatalog(pack, arcaneSounds, source, names, dest, run)
    else if (pack === commerce) renderCatalog(pack, commerceSounds, source, names, dest, run)
    else if (pack === bestiaryPack) renderCatalog(pack, bestiarySounds, source, names, dest, run)
    else if (pack === "alcateia-264") renderCatalog(pack,wildSounds,source,names,dest,run)
    else if (pack === solarPack) renderCatalog(pack, solarSounds, source, names, dest, run)
    else if (pack === legionPack) renderCatalog(pack, legionSounds, source, names, dest, run)
    else if (pack === heroPack) renderCatalog(pack, heroSounds, source, names, dest, run)
    else if (pack === "godric-01") renderCatalog(pack, godricSounds, source, names, dest, run)
    else if (mode === "generate") {
        const output = join(mkdtempSync(join(tmpdir(), "grim-audio-")), "masters")
        console.log(output)
        run(`${source}/forja.py`, output)
        if (pack === "navegacao-01" && process.argv[4] === "--author") {
            run("scripts/audio-rig/measure.py", output, output, ...strict)
            for (const name of ["sources.json","conferencia.json"]) copyFileSync(join(output,name),join(source,name))
        }
        verify(pack, source, names, output, true)
        run("scripts/audio-rig/measure.py", source, output, ...strict)
    } else if (mode === "import") {
        verify(pack, source, names, folder, true)
        run("scripts/audio-rig/measure.py", source, folder, ...strict)
        mkdirSync(dest, { recursive: true })
        for (const name of names) copyFileSync(`${folder}/${name}.mp3`, `${dest}/${name}.mp3`)
    } else throw Error("Invalid mode")
}

function renderCombat(pack: string, source: string, dest: string, run: (file: string, ...args: string[]) => unknown) {
    if (mode !== "generate" && mode !== "import") throw Error("Invalid mode")
    const variable = pack === lairPack ? "SFX_LAIR" : pack === forestPack ? "SFX_FOREST" : pack === templePack ? "SFX_TEMPLE" : pack === underworldPack ? "SFX_UNDERWORLD" : pack === physicalPack ? "SFX_PHYSICAL" : pack === poisonPack ? "SFX_POISON" : pack === firePack ? "SFX_FIRE" : pack === dungeonPack ? "SFX_DUNGEON" : "SFX_COMBAT"
    const output = mode === "generate" ? mkdtempSync(join(tmpdir(), `grim-${pack}-`)) : process.env[variable]
    if (!output) throw Error(`Set ${variable} to the generated directory`)
    console.log(output)
    const family = Object.entries(sounds).filter(([, s]) => s.pack === pack)
    const spec = JSON.stringify(Object.fromEntries(family.map(([key, s]) => [key, s.duration])))
    run(`${source}/forja.py`, output, spec, mode)
    run("scripts/audio-rig/measure.py", output, output, ...(pack===poisonPack||pack===physicalPack?["--strict"]:[]))
    if (mode === "generate") return
    // SFX_LAIR may be a read-only archive. Decode before replacing distributed files.
    const staging = pack === lairPack ? mkdtempSync(join(tmpdir(), "grim-sweep-")) : undefined
    try {
        const sweep = staging && join(staging, basename(sweepModule))
        if (sweep) run(`${source}/sweep.py`, output, sweep)
        mkdirSync(dest, { recursive: true })
        for (const [, s] of family) for (const file of s.files) copyFileSync(join(output, basename(file)), `public/assets/${file}`)
        for (const name of ["sources.json", "conferencia.json"]) copyFileSync(join(output, name), join(source, name))
        if (sweep) copyFileSync(sweep, sweepModule)
    } finally {
        if (staging) rmSync(staging, { recursive: true, force: true })
    }
    const names = family.flatMap(([, s]) => s.files.map((file) => basename(file, ".mp3")))
    verify(pack, source, names, dest, false)
}

function renderCatalog(pack: string, catalog: object, source: string, names: string[], dest: string, run: (file: string, ...args: string[]) => unknown) {
    if (mode !== "generate" && mode !== "import") throw Error("Invalid mode")
    const output = join(mkdtempSync(join(tmpdir(), "grim-audio-")), "masters")
    console.log(output)
    run(`${source}/forja.py`, output, JSON.stringify(catalog))
    const manifest = mode === "import" ? output : source
    verify(pack, manifest, names, output, true)
    run("scripts/audio-rig/measure.py", manifest, output)
    if (mode === "generate") return
    mkdirSync(dest, { recursive: true })
    for (const file of ["sources.json", "conferencia.json"]) copyFileSync(join(output, file), join(source, file))
    for (const name of names) copyFileSync(`${output}/${name}.mp3`, `${dest}/${name}.mp3`)
}
