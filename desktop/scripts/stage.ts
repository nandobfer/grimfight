import { build } from "esbuild"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { parseChannel } from "../src/channel.ts"
import { matches, parseRelease } from "../src/release.ts"

export const desktop = join(import.meta.dirname, "..")
export const root = join(desktop, "..")
const dist = join(root, "dist")

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"))

export const gameVersion: string = read(join(root, "package.json")).version

/** Builds `folder/app` (shell code) and `folder/resources` (game files, channel and icon). */
export async function stage(folder: string, channelName: string) {
    const app = join(folder, "app")
    const resources = join(folder, "resources")
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(app, { recursive: true })
    mkdirSync(resources, { recursive: true })

    const channels = read(join(desktop, "channels.json"))
    if (!Object.hasOwn(channels, channelName)) throw Error(`Unknown channel ${channelName}. Known: ${Object.keys(channels).join(", ")}`)
    writeFileSync(join(resources, "channel.json"), JSON.stringify(parseChannel({ name: channelName, ...channels[channelName] })))
    cpSync(join(root, "public/pwa/icon-512.png"), join(resources, "icon.png"))

    await build({
        entryPoints: { main: join(desktop, "src/main.ts"), preload: join(desktop, "src/preload.ts") },
        outdir: app,
        outExtension: { ".js": ".cjs" },
        bundle: true,
        platform: "node",
        format: "cjs",
        target: "node24",
        external: ["electron"],
        logLevel: "warning",
    })
    writeFileSync(join(app, "package.json"), JSON.stringify({ name: "grimfight", productName: "Grim Fight", version: gameVersion, main: "main.cjs" }))

    // The offline inventory is the list of everything the game needs: nothing else is packaged.
    const inventory = join(dist, "offline.json")
    const release = parseRelease(read(inventory))
    for (const file of release.files) {
        const source = join(dist, file.file)
        if (!matches(readFileSync(source), file)) throw Error(`${file.file} differs from offline.json. Run pnpm build-nolog again.`)
        const target = join(resources, "game", file.file)
        mkdirSync(dirname(target), { recursive: true })
        cpSync(source, target)
    }
    cpSync(inventory, join(resources, "game/offline.json"))
    return { app, resources, release }
}
