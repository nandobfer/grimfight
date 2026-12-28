import { audioPaths } from "../src/game/systems/Audio/AudioCatalog.ts"
import { musicPaths } from "../src/game/systems/Audio/MusicCatalog.ts"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { extname, join } from "node:path"
import { catalog } from "../scripts/item-rig/catalog.ts"
import { versionRuntimeAsset } from "../src/game/creature/visual/runtimeAssetUrl.ts"
import { coin, skullPath, heartPath } from "../src/game/ui/CounterAssets.ts"
import { itemPath } from "../src/game/systems/Items/ItemIconLayout.ts"
import { AdventureHealthPotion } from "../src/game/systems/Adventure/Economy/AdventureHealthPotion.ts"
import { EffectVisualRegistry } from "../src/game/fx/visual/EffectVisualRegistry.ts"
import { CREATURE_RIG_CATALOG } from "../src/game/creature/visual/CreatureRigCatalog.ts"
import { arenas } from "../src/game/systems/Arena/ArenaPresets.ts"
import { themes } from "../src/game/systems/Arena/ArenaThemeRegistry.ts"
import { REQUIRED_SHELL } from "../src/platform/desktop.ts"
import { previewPath } from "../src/game/systems/Arena/ArenaCanvas.ts"

const types = {
    mp3: "audio/mpeg",
    html: "text/html",
    js: "text/javascript",
    css: "text/css",
    json: "application/json",
    woff2: "font/woff2",
    woff: "font/woff",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
}

export function runtimePaths(version) {
    const paths = new Set()
    const add = (path) => paths.add(versionRuntimeAsset("assets/" + path, version))
    for (const { id } of [...themes, ...themes.map(({id})=>({id:id+'-adventure'}))]) {
        add(`arenas/${id}.png`)
        add(`arenas/${id}.json`)
        add(`arenas/${id}-normal.png`)
    }
    for (const { id } of themes) for (const size of arenas) add(previewPath(id, size.id))
    add("ui/courtyard.png")
    for (const path of audioPaths) add(path)
    for (const path of musicPaths) add(path)
    for (const rig of CREATURE_RIG_CATALOG) {
        add(rig.texturePath)
        add(rig.atlasPath)
        if (rig.portraitPath) paths.add("assets/" + rig.portraitPath)
    }
    for (const path of EffectVisualRegistry.atlasPaths()) add(path)
    for (const key of catalog().keys()) paths.add("assets/" + itemPath(key))
    paths.add("assets/" + itemPath(AdventureHealthPotion.key))
    for (const path of [coin.path, skullPath, heartPath]) add(path)
    return paths
}

export function pwaInventory(version) {
    return {
        name: "grim-offline",
        writeBundle({ dir }, bundle) {
            const paths = runtimePaths(version)
            for (const file of ["index.html", "manifest.json", "style.css", "favicon.png", "grimfight.png", "pwa/apple-touch-icon.png"])
                paths.add(file)
            for (const icon of JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")).icons) paths.add(icon.src.slice(1))
            for (const file of Object.values(bundle)) {
                if (file.type === "chunk" && file.facadeModuleId?.endsWith("/preview/PreviewPage.tsx")) continue
                if (/\.(js|css|woff2?)$/.test(file.fileName)) paths.add(file.fileName)
            }
            const groups = {}
            const files = [...paths].sort().map((path) => {
                const file = path.split("?")[0],
                    bytes = readFileSync(join(dir, file))
                const type = types[extname(file).slice(1)]
                if (!type || !bytes.length) throw Error(`Invalid offline asset: ${file}`)
                const group = file.match(/^assets\/(\w+)\//)?.[1] ?? "app"
                groups[group] = (groups[group] ?? 0) + bytes.length
                return { url: "/" + path, file, group, type, size: bytes.length, hash: createHash("sha256").update(bytes).digest("hex") }
            })
            const data = JSON.stringify({ version, shell: REQUIRED_SHELL, groups, files })
            writeFileSync(join(dir, "offline.json"), data)
            // Bind the exact inventory to this worker even across a concurrent deploy.
            const source = readFileSync("src/pwa/worker.js", "utf8")
            writeFileSync(join(dir, "sw.js"), `const release=${data};\n` + source)
            writeFileSync(join(dir, "worker-body.js"), source)
        },
    }
}
