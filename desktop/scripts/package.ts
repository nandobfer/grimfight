import { flipFuses, FuseV1Options, FuseVersion } from "@electron/fuses"
import { packager } from "@electron/packager"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, createReadStream, createWriteStream, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { pipeline } from "node:stream/promises"
import { parseArgs } from "node:util"
import sharp from "sharp"
import { ZipFile } from "yazl"
import { icon } from "../../assets-src/pwa/icon.ts"
import { desktop, gameVersion, root, stage } from "./stage.ts"

/**
 * Packages `dist/` for Windows and Linux: `pnpm desktop:package [--platform win32] [--channel steam]`.
 * The same `dist/` and commit always give the same files.
 */
const { values } = parseArgs({
    options: { platform: { type: "string", multiple: true, default: ["win32", "linux"] }, channel: { type: "string", default: "direct" } },
})
const build = join(desktop, "build")
const out = join(desktop, "out")
const date = new Date(1000 * Number(process.env.SOURCE_DATE_EPOCH ?? execFileSync("git", ["log", "-1", "--format=%ct"], { cwd: root })))
const electronVersion: string = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8")).devDependencies.electron

/** ICO container with PNG images, from the same drawing as the web icons. */
async function windowsIcon(path: string) {
    const sizes = [16, 32, 48, 256]
    const images = await Promise.all(sizes.map((size) => sharp(icon(false)).resize(size).png().toBuffer()))
    const header = Buffer.alloc(6 + 16 * sizes.length)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(sizes.length, 4)
    let offset = header.length
    images.forEach((image, i) => {
        const entry = 6 + 16 * i
        header.writeUInt8(sizes[i] % 256, entry)
        header.writeUInt8(sizes[i] % 256, entry + 1)
        header.writeUInt16LE(1, entry + 4)
        header.writeUInt16LE(32, entry + 6)
        header.writeUInt32LE(image.length, entry + 8)
        header.writeUInt32LE(offset, entry + 12)
        offset += image.length
    })
    writeFileSync(path, Buffer.concat([header, ...images]))
}

async function zip(folder: string, path: string) {
    const archive = new ZipFile()
    for (const name of (readdirSync(folder, { recursive: true }) as string[]).sort()) {
        const file = join(folder, name)
        if (statSync(file).isFile()) archive.addFile(file, join(basename(folder), name), { mtime: date, mode: 0o100644, forceDosTimestamp: true })
    }
    archive.end()
    await pipeline(archive.outputStream, createWriteStream(path))
}

function tarball(folder: string, path: string) {
    execFileSync(
        "tar",
        ["--sort=name", `--mtime=${date.toISOString()}`, "--owner=0", "--group=0", "--numeric-owner", "--mode=u+rw,go+rX,go-w"]
            .concat(["--use-compress-program=gzip -n", "-cf", path, "-C", join(folder, ".."), basename(folder)]),
        { stdio: "inherit" },
    )
}

async function sha256(path: string) {
    const hash = createHash("sha256")
    await pipeline(createReadStream(path), hash)
    return hash.digest("hex")
}

const { app, resources, release } = await stage(join(build, "package"), values.channel)
await windowsIcon(join(build, "icon.ico"))
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const sums: string[] = []
for (const platform of values.platform) {
    if (platform !== "win32" && platform !== "linux") throw Error(`Unsupported platform ${platform}`)
    const windows = platform === "win32"
    const [packaged] = await packager({
        dir: app,
        out: build,
        overwrite: true,
        platform,
        arch: "x64",
        electronVersion,
        name: "Grim Fight",
        executableName: "grimfight",
        appVersion: gameVersion,
        appCopyright: "Copyright (C) Fernando Burgos",
        asar: true,
        prune: false,
        quiet: true,
        extraResource: ["game", "channel.json", "icon.png"].map((name) => join(resources, name)),
        ...(windows && { icon: join(build, "icon.ico"), win32metadata: { CompanyName: "Fernando Burgos", FileDescription: "Grim Fight" } }),
    })
    // Chromium splits the Linux sandbox helper's path on spaces: the folder can't have the product name.
    const folder = join(build, `grimfight-${platform}-x64`)
    rmSync(folder, { recursive: true, force: true })
    renameSync(packaged, folder)
    const executable = join(folder, windows ? "grimfight.exe" : "grimfight")
    await flipFuses(executable, {
        version: FuseVersion.V1,
        [FuseV1Options.RunAsNode]: false,
        [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
        [FuseV1Options.EnableNodeCliInspectArguments]: false,
        [FuseV1Options.OnlyLoadAppFromAsar]: true,
        [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
        // Electron only checks this on Windows and macOS.
        [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: windows,
    })
    cpSync(join(root, "LICENSE"), join(folder, "LICENSE.grimfight.txt"))

    const name = `grimfight-${gameVersion}-${values.channel}-${windows ? "windows-x64.zip" : "linux-x64.tar.gz"}`
    const target = join(out, name)
    if (windows) await zip(folder, target)
    else tarball(folder, target)
    sums.push(`${await sha256(target)}  ${name}`)
    console.log(`${name}: ${(statSync(target).size / 1048576).toFixed(1)} MiB, content ${release.version}, Electron ${electronVersion}`)
}
writeFileSync(join(out, "SHA256SUMS"), sums.join("\n") + "\n")
