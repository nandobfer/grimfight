import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

const mode = process.argv[2]
const source = process.env.MUSIC_SOURCE
const adventure = process.argv[3] === "s23"
const tower = process.argv[3] === "s22"
const s25 = process.argv[3] === "s25"
const s26 = process.argv[3] === "s26"
const thematic = process.argv[3] === "s24"
if (mode === "generate") {
    if (!source) throw Error("Set MUSIC_SOURCE to the private master directory")
    const archive = process.env.SFX_VSCO
    const sha = createHash("sha256")
    if (archive) for await (const part of createReadStream(archive)) sha.update(part)
    if (!archive || sha.digest("hex") !== "aa94aaf77fadd5f893654eab905ac3df218c3037a6a2ab6f1b587d4d573bea38")
        throw Error("Provide the VSCO 2 CE archive via SFX_VSCO")
    const render = (...args:string[]) => execFileSync("uv", ["run", "--offline", "--no-project", "--with", "numpy==2.5.5", "--with", "scipy==1.18.1",
        "--with", "soundfile==0.14.0", "--with", "imageio-ffmpeg==0.8.2", "python", "-B",
        ...args], { stdio: "inherit", env: {...process.env, OPENBLAS_NUM_THREADS:"1", OMP_NUM_THREADS:"1",
            PYTHONPATH:resolve("scripts/music-rig"), MUSIC_SOURCE:resolve(source), SFX_VSCO:resolve(archive)} })
    if (s26) {
        mkdirSync(source,{mode:0o700})
        render("scripts/music-rig/orchestra.py")
        for(const name of ["throne-of-damnation","lord-of-hell","the-fallen-angel"])
            render(`assets-src/audio/music/${name}.py`)
        render("scripts/music-rig/s26.py")
        process.exit(0)
    }
    if (s25) {
        mkdirSync(source,{mode:0o700})
        render("scripts/music-rig/s25.py")
        process.exit(0)
    }
    if (thematic) {
        const score=process.env.MUSIC_SCORE ?? "assets-src/audio/music/wrath-of-the-ancients.py"
        if (!existsSync(score) || !process.env.MUSIC_V3) throw Error("Provide MUSIC_SCORE and MUSIC_V3")
        mkdirSync(source,{mode:0o700})
        render("scripts/music-rig/orchestra.py")
        render(resolve(score))
        render("scripts/music-rig/s24.py")
        process.exit(0)
    }
    if (adventure) {
        mkdirSync(source, {mode:0o700})
        render("scripts/music-rig/orchestra.py")
        for (const name of ["no-way-back","king-of-the-dead"]) render(`assets-src/audio/music/${name}.py`)
        render("scripts/music-rig/adventure.py")
        process.exit(0)
    }
    if (tower) {
        // Exclusive output: never overwrite a previous take or a source directory.
        mkdirSync(source, {mode:0o700})
        render("scripts/music-rig/orchestra.py")
        for (const score of ["before-the-battle","the-endless-tower","ascension","the-last-breath"])
            render(`assets-src/audio/music/${score}.py`)
        render("scripts/music-rig/tower.py")
        process.exit(0)
    }
    mkdirSync(source, {recursive:true})
    const {music,tracks} = await import("../../src/game/systems/Audio/MusicCatalog.ts")
    render("scripts/music-rig/orchestra.py")
    for (const id of tracks) if (music[id].pack==="s21") render(music[id].recipe)
    render("scripts/music-rig/export.py", source, resolve(source, "music"))
} else if (mode !== "check" && mode !== "import") throw Error("Invalid command")
const root = mode === "check" ? "public/assets" : source
if (!root) throw Error("Set MUSIC_SOURCE")
const files = new Set<string>()
let verified=0
const {music,tracks} = await import("../../src/game/systems/Audio/MusicCatalog.ts")
if (mode==="import" && tower && !music.before.distributable) throw Error("S22 pending D9 clearance")
for (const id of tracks) {
    const track = music[id]
    if (mode!=="check" && track.pack!==(s26?"s26":thematic?"s24":s25?"s25":tower?"s22":adventure?"s23":"s21")) continue
    if (mode==="import" && s25 && "source" in track) {
        const dir=process.env.MUSIC_V3
        if (!dir || createHash("sha256").update(readFileSync(resolve(dir,"masters",track.source.arquivo.replace(/\.mp3$/, ".wav")))).digest("hex")!==track.master)
            throw Error(`Different master: ${id}`)
    }
    verified++
    const attribution=track.terms==="CC-BY-4.0" ? "CC BY 4.0" : track.terms
    if (!track.distributable || !existsSync(track.recipe) || !attribution || attribution==="private" ||
        (track.pack!=="s24" && attribution!=="CC BY 4.0") ||
        !readFileSync(track.license,"utf8").includes(attribution) || !track.instruments.includes("CC0") ||
        track.markers.some((frame,i)=>frame < 0 || frame >= track.frames || (i>0 && frame <= track.markers[i-1])))
        throw Error(`Invalid production metadata: ${id}`)
    if ((mode === "generate" || (mode==="import" && (adventure || thematic || s26))) && createHash("sha256").update(readFileSync(resolve(root,id+".wav"))).digest("hex") !== track.master)
        throw Error(`Different master: ${id}`)
    let at = 0
    for (const block of track.chunks) {
        const data = readFileSync(resolve(root, block.file))
        if (files.has(block.file) || block.start !== at || block.frames <= 0 || data.length !== block.bytes ||
            createHash("sha256").update(data).digest("hex") !== block.hash) throw Error(block.file)
        files.add(block.file)
        at += block.frames
    }
    if (at !== track.frames || !track.chunks.some(b => b.start === track.loop)) throw Error(id)
}
if (mode === "import" && s25 && !verified) throw Error("S25 pending distribution clearance")
if (mode === "import" && verified) {
    mkdirSync("public/assets/music", {recursive:true})
    for (const file of files) copyFileSync(resolve(root, file), resolve("public/assets", file))
}
console.log(`${verified} tracks, ${files.size} verified blocks`)
