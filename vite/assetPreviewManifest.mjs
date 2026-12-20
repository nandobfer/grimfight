import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"

const virtualModuleId = "virtual:asset-preview-manifest"
const resolvedVirtualModuleId = `\0${virtualModuleId}`

const assetRoots = {
    creatures: "public/assets/spritesheets/characters",
    monsters: "public/assets/spritesheets/monsters",
    portraits: "public/assets/portraits",
    fx: "public/assets/particles/rig",
}

const extensions = {
    portraits: new Set([".webp", ".png", ".jpg", ".jpeg", ".svg"]),
    fx: new Set([".json"]),
}

function toAssetUrl(filePath) {
    const relativePath = path.relative(path.resolve(process.cwd(), "public"), filePath).replaceAll(path.sep, "/")
    const hash = crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 12)

    return `/${relativePath}?v=${hash}`
}

function readCreatureAtlas(file) {
    try {
        const data = JSON.parse(fs.readFileSync(file, "utf8"))
        return data && typeof data === "object" && data.frames && data.animations ? data : undefined
    } catch {
        return undefined
    }
}

/**
 * Creature a rig atlas names (`meta.creature`), or undefined.
 *
 * @param {unknown} data
 * @returns {string | undefined}
 */
function atlasCreatureName(data) {
    const creature = data && typeof data === "object" ? data.meta?.creature : undefined
    return typeof creature === "string" && creature ? creature : undefined
}

export function groupRigAtlasFiles(fileNames, readAtlas) {
    const files = new Set(fileNames)
    const groups = []
    for (const fileName of fileNames) {
        if (path.extname(fileName).toLowerCase() !== ".json") continue
        const base = path.basename(fileName, path.extname(fileName))
        if (!files.has(`${base}.png`)) continue
        const data = readAtlas(fileName)
        const creature = atlasCreatureName(data)
        if (!data?.animations || !data.frames || !creature || (base !== creature && base !== `${creature}-rig`)) continue
        groups.push({ name: creature, atlas: { texture: `${base}.png`, json: fileName } })
    }
    return groups.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
}

function fileNamesIn(root) {
    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
}

const helynaFormLabels = { druid_bear: "Urso de Helyna", druid_cat: "Onça de Helyna" }

function collectRigAtlases(directory) {
    const root = path.resolve(process.cwd(), directory)
    if (!fs.existsSync(root)) return []

    return groupRigAtlasFiles(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName))).map((group) => {
        const data = readCreatureAtlas(path.join(root, group.atlas.json))
        const drawMargin = Math.max(0, ...Object.values(data?.clips ?? {}).map((clip) => -Math.min(clip.drawArea?.x ?? 0, clip.drawArea?.y ?? 0)))
        const name = (data?.meta?.formOf === "helyna" ? helynaFormLabels[group.name] : undefined) ?? group.name
        return {
            name: group.name,
            label: name,
            path: toAssetUrl(path.join(root, group.atlas.texture)),
            atlas: { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)), ...(drawMargin ? { drawMargin } : {}) },
        }
    }).filter((item) => item.path)
}

function collectCreatures() {
    return [...collectRigAtlases(assetRoots.creatures), ...collectRigAtlases(assetRoots.monsters)].sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
}

function collectAssets(kind) {
    const root = path.resolve(process.cwd(), assetRoots[kind])
    if (!fs.existsSync(root)) return []

    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
            const extension = path.extname(entry.name).toLowerCase()
            if (!extensions[kind].has(extension)) return undefined

            const name = path.basename(entry.name, path.extname(entry.name))
            if (kind === 'fx') {
                const file = path.join(root, entry.name)
                const image = path.join(root, `${name}.png`)
                const data = readCreatureAtlas(file)
                if (!fs.existsSync(image) || data?.meta?.id !== name || !data.clips?.play || !data.animations.play?.every(frame=>data.frames[frame])) throw Error(`Invalid FX pair: ${name}`)
                const texture = toAssetUrl(image)
                return { name, label:name, path:texture, atlas:{texture,json:toAssetUrl(file)} }
            }
            return {
                name,
                label: name,
                path: toAssetUrl(path.join(root, entry.name)),
            }
        })
        .filter(Boolean)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
}

export function assetPreviewManifest() {
    return {
        name: "asset-preview-manifest",
        resolveId(id) {
            if (id === virtualModuleId) return resolvedVirtualModuleId
            return undefined
        },
        load(id) {
            if (id !== resolvedVirtualModuleId) return undefined

            const manifest = {
                creatures: collectCreatures(),
                portraits: collectAssets("portraits"),
                fx: collectAssets("fx"),
            }

            return `export default ${JSON.stringify(manifest, null, 2)}`
        },
    }
}
