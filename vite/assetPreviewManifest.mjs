import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"

const virtualModuleId = "virtual:asset-preview-manifest"
const resolvedVirtualModuleId = `\0${virtualModuleId}`

const assetRoots = {
    creatures: "public/assets/spritesheets/characters",
    portraits: "public/assets/portraits",
    fx: "public/assets/particles",
}

const extensions = {
    creatures: new Set([".svg"]),
    portraits: new Set([".webp", ".png", ".jpg", ".jpeg", ".svg"]),
    fx: new Set([".svg"]),
}

function toAssetUrl(filePath) {
    const relativePath = path.relative(path.resolve(process.cwd(), "public"), filePath).replaceAll(path.sep, "/")
    const hash = crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 12)

    return `/${relativePath}?v=${hash}`
}

/**
 * Groups the creature files of one directory by name: the SVG spritesheet and, when both
 * `<name>.png` and `<name>.json` exist and the JSON is a creature atlas (has `animations`), the
 * rig atlas. Lone JSON or PNG files (legacy sheets such as archer.json) are not atlases.
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => boolean} isCreatureAtlas
 * @returns {{ name: string, svg?: string, atlas?: { texture: string, json: string } }[]}
 */
export function groupCreatureFiles(fileNames, isCreatureAtlas) {
    const files = new Set(fileNames)
    const groups = new Map()
    const group = (name) => {
        if (!groups.has(name)) groups.set(name, { name })
        return groups.get(name)
    }

    for (const fileName of fileNames) {
        const extension = path.extname(fileName).toLowerCase()
        const name = path.basename(fileName, path.extname(fileName))
        if (extension === ".svg") group(name).svg = fileName
        if (extension === ".json" && files.has(`${name}.png`) && isCreatureAtlas(fileName)) {
            group(name).atlas = { texture: `${name}.png`, json: fileName }
        }
    }

    return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
}

function readsAsCreatureAtlas(file) {
    try {
        const data = JSON.parse(fs.readFileSync(file, "utf8"))
        return Boolean(data && typeof data === "object" && data.frames && data.animations)
    } catch {
        return false
    }
}

function collectCreatures() {
    const root = path.resolve(process.cwd(), assetRoots.creatures)
    if (!fs.existsSync(root)) return []

    const fileNames = fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)

    return groupCreatureFiles(fileNames, (jsonFileName) => readsAsCreatureAtlas(path.join(root, jsonFileName))).map((group) => {
        const atlas = group.atlas
            ? { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)) }
            : undefined
        return {
            name: group.name,
            label: atlas && group.svg ? `${group.name} (SVG + atlas)` : group.name,
            path: group.svg ? toAssetUrl(path.join(root, group.svg)) : atlas?.texture ?? "",
            ...(atlas ? { atlas } : {}),
        }
    }).filter((item) => item.path)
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
