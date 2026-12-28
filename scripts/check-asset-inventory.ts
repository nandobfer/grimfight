import { audioPaths } from "../src/game/systems/Audio/AudioCatalog.ts"
import { musicPaths } from "../src/game/systems/Audio/MusicCatalog.ts"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { createHash } from "node:crypto"
import { catalog } from "./item-rig/catalog.ts"
import { itemRigs } from "../assets-src/items/index.ts"
import { createServer } from "vite"
import { effects } from "./fx-rig/effects.ts"
import { CREATURE_RIG_CATALOG } from "../src/game/creature/visual/CreatureRigCatalog.ts"
import { coin, skullPath, heartPath } from "../src/game/ui/CounterAssets.ts"
import { versionRuntimeAsset } from "../src/game/creature/visual/runtimeAssetUrl.ts"

const root = process.argv.includes("--dist") ? "dist" : "public"
const html = readFileSync(root === 'dist' ? 'dist/index.html' : 'index.html', 'utf8')
const preview = new URL('https://localhost/preview/fx-threshold-smoke')
const base = new URL(html.match(/<base href="([^"]+)"/)?.[1] ?? '', preview)
for (const [, value] of html.matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
    const url = new URL(value, base)
    if (url.origin !== preview.origin) continue
    const dir = root === 'public' && url.pathname.startsWith('/src/') ? '.' : root
    if (!existsSync(dir + url.pathname)) throw Error(`Broken HTML reference on ${preview.pathname}: ${url.pathname}`)
}
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"))
const retired: Record<string, string> = json("docs/evidence/gri-200/removed.json")
const hashes = new Set(Object.values(retired))
const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).map((name) => `${dir}/${name}`)
const expected = new Set([coin.path, skullPath, heartPath, "ui/courtyard.png"])
function pair(base: string) {
    if (expected.has(base + ".png")) throw Error(`Duplicate atlas ${base}`)
    expected.add(base + ".png")
    expected.add(base + ".json")
}
const items = catalog()
expected.add('items/healthpotion.png')
if (items.size !== Object.keys(itemRigs).length) throw Error("Item catalog mismatch")
for (const [key, category] of items) {
    if (itemRigs[key]?.category !== category) throw Error(`Invalid item rig ${key}`)
    expected.add(`items/${key}.png`)
}
for (const { texturePath, portraitPath } of CREATURE_RIG_CATALOG) {
    pair(texturePath.slice(0, -4))
    if (portraitPath) expected.add(portraitPath)
}
for (const { name } of json("docs/evidence/gri-109/inventory.json")) {
    pair(`arenas/${name}`)
    expected.add(`arenas/${name}-normal.png`)
    if (!name.endsWith("-adventure"))
        for (const size of ["classic", "expanded", "rectangular"]) expected.add(`arenas/previews/${name}/${size}.webp`)
}
const { inventory } = json("docs/evidence/gri-107/inventory.json")
if (Object.keys(inventory).length !== effects.length) throw Error("FX inventory mismatch")
// Resolve the same extensionless imports as the browser without starting a listener.
const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
})
try {
    const { EffectVisualRegistry } = await server.ssrLoadModule("/src/game/fx/visual/EffectVisualRegistry.ts")
    const keys = new Set<string>(),
        pages = new Set<string>()
    EffectVisualRegistry.preload({
        textures: { exists: () => false },
        load: {
            atlas(key: string, url: string, data: string) {
                const path = url.split("?")[0]
                if (keys.has(key) || pages.has(path) || url !== versionRuntimeAsset(path) || data !== versionRuntimeAsset(path.replace(/\.png$/, ".json")))
                    throw Error(`Invalid preload ${key}`)
                keys.add(key)
                pages.add(path)
            },
        },
    })
    if (pages.size !== effects.length || effects.some(({ id }) => !pages.has(`particles/rig/${id}.png`)))
        throw Error("FX registry mismatch")
} finally {
    await server.close()
}
for (const { id } of effects) {
    pair(`particles/rig/${id}`)
    const { frames, animations, meta } = json(`${root}/assets/particles/rig/${id}.json`)
    if (!inventory[id] || meta.id !== id || animations.play.some((name: string) => !frames[name])) throw Error(`Invalid FX ${id}`)
}
const shell = new Set(["grimfight.png", "favicon.png", "manifest.json", "pwa/apple-touch-icon.png",
    "pwa/icon-192.png", "pwa/icon-512.png", "pwa/icon-maskable-512.png"])
if (root === "dist") shell.add("offline.json")
for (const path of audioPaths) expected.add(path)
for (const path of musicPaths) expected.add(path)
for (const path of [...files(root), ...files("assets-src")]) {
    if (!/\.(mp3|wav|ogg|flac|png|webp|gif|jpe?g|svg|json|Identifier)$/i.test(path)) continue
    if (
        path.startsWith(`${root}/`) &&
        !shell.has(path.slice(root.length + 1)) &&
        (!path.startsWith(`${root}/assets/`) || !expected.delete(path.slice(root.length + 8)))
    )
        throw Error(`Unknown asset ${path}`)
    // The PWA reuses the favicon URL. Keep rejecting the retired image by its digest.
    if ((path !== "public/favicon.png" && Object.hasOwn(retired, path)) || hashes.has(createHash("sha256").update(readFileSync(path)).digest("hex")))
        throw Error(`Retired file ${path}`)
}
if (expected.size) throw Error(`Missing assets: ${[...expected]}`)
const forbidden = Object.keys(retired)
    .filter((p) => p !== "public/favicon.png" && (p.startsWith("public/") || p.startsWith("assets-src/")))
    .map((p) => p.replace(/^public\/(assets\/)?/, ""))
for (const dir of ["src", "scripts", "vite"])
    for (const file of files(dir)) {
        if (!/\.[cm]?[jt]sx?$/.test(file)) continue
        const text = readFileSync(file, "utf8")
        for (const path of forbidden)
            if (['"', "'", "`", "/"].some((prefix) => text.includes(prefix + path))) throw Error(`${file} still uses ${path}`)
    }
console.log(`${root}: ${effects.length} FX, ${items.size} items, ${CREATURE_RIG_CATALOG.length} creatures; inventory OK`)
