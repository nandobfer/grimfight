import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"

const virtualModuleId = "virtual:asset-preview-manifest"
const resolvedVirtualModuleId = `\0${virtualModuleId}`

const assetRoots = {
    creatures: "public/assets/spritesheets/characters",
    monsters: "public/assets/spritesheets/monsters",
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

function readCreatureAtlas(file) {
    try {
        const data = JSON.parse(fs.readFileSync(file, "utf8"))
        return data && typeof data === "object" && data.frames && data.animations ? data : undefined
    } catch {
        return undefined
    }
}

function readsAsCreatureAtlas(file) {
    return Boolean(readCreatureAtlas(file))
}

/**
 * Visual a rig atlas replaced, from its `meta.legacy` (path relative to public/assets), or undefined.
 *
 * @param {unknown} data
 * @returns {{ path: string, layout: "svg" | "lpc" } | undefined}
 */
export function atlasLegacyVisual(data) {
    const legacy = data && typeof data === "object" ? data.meta?.legacy : undefined
    if (!legacy || typeof legacy.path !== "string" || (legacy.layout !== "svg" && legacy.layout !== "lpc")) return undefined
    const attack = legacyClassAttack(legacy.attack)
    return { path: legacy.path, layout: legacy.layout, ...(attack ? { attack } : {}) }
}

/**
 * Single attack a legacy class played instead of the layout's attack rows (`meta.legacy.attack`,
 * GRI-61), or undefined when absent or malformed.
 *
 * @param {unknown} attack
 * @returns {{ action: "attacking", startingFrame: number, usedFramesPerRow: number, impactFrame: number } | undefined}
 */
function legacyClassAttack(attack) {
    if (!attack || typeof attack !== "object" || attack.action !== "attacking") return undefined
    const integers = [attack.startingFrame, attack.usedFramesPerRow, attack.impactFrame]
    if (!integers.every((value) => Number.isInteger(value) && value >= 0)) return undefined
    if (attack.impactFrame < 1 || attack.impactFrame > attack.usedFramesPerRow) return undefined
    return { action: "attacking", startingFrame: attack.startingFrame, usedFramesPerRow: attack.usedFramesPerRow, impactFrame: attack.impactFrame }
}

/**
 * Rig atlases of the character directory written next to a legacy PNG sheet (LPC characters,
 * GRI-61): `<name>-rig.{png,json}` whose `meta.creature` is not the file name. They are listed under
 * their creature, like the monster atlases, and kept out of the SVG grouping (where they would
 * become a creature called `<name>-rig`).
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => unknown} readAtlas
 */
export function splitCharacterRigAtlases(fileNames, readAtlas) {
    const rigAtlases = groupRigAtlasFiles(fileNames, readAtlas).filter((group) => path.basename(group.atlas.json, ".json") !== group.name)
    const taken = new Set(rigAtlases.flatMap((group) => [group.atlas.json, group.atlas.texture]))
    return { rigAtlases, rest: fileNames.filter((fileName) => !taken.has(fileName)) }
}

/**
 * Rig atlases of a directory that only holds legacy PNG sheets (monsters): `<file>.json` with a
 * sibling `<file>.png` and a creature atlas `meta` naming the creature and the visual it replaced.
 * Legacy sheets alone are not listed (the monster sheets were never in the preview).
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => unknown} readAtlas
 * @returns {{ name: string, atlas: { texture: string, json: string }, legacy: { path: string, layout: "svg" | "lpc" } }[]}
 */
export function groupRigAtlasFiles(fileNames, readAtlas) {
    const files = new Set(fileNames)
    const groups = []
    for (const fileName of fileNames) {
        if (path.extname(fileName).toLowerCase() !== ".json") continue
        const base = path.basename(fileName, path.extname(fileName))
        if (!files.has(`${base}.png`)) continue
        const data = readAtlas(fileName)
        const legacy = atlasLegacyVisual(data)
        const creature = data && typeof data === "object" ? data.meta?.creature : undefined
        if (!legacy || typeof creature !== "string") continue
        groups.push({ name: creature, atlas: { texture: `${base}.png`, json: fileName }, legacy })
    }
    return groups.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
}

function fileNamesIn(root) {
    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
}

function legacyEntry(legacy) {
    const file = path.resolve(process.cwd(), "public/assets", legacy.path)
    return fs.existsSync(file) ? { path: toAssetUrl(file), layout: legacy.layout, ...(legacy.attack ? { attack: legacy.attack } : {}) } : undefined
}

function comparisonLabel(name, legacy) {
    return `${name} (${legacy.layout.toUpperCase()} + atlas)`
}

function rigAtlasEntry(root, group) {
    const legacy = legacyEntry(group.legacy)
    if (!legacy) return undefined
    return {
        name: group.name,
        label: comparisonLabel(group.name, legacy),
        path: legacy.path,
        atlas: { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)) },
        legacy,
    }
}

function collectCharacterCreatures() {
    const root = path.resolve(process.cwd(), assetRoots.creatures)
    if (!fs.existsSync(root)) return []

    const { rigAtlases, rest } = splitCharacterRigAtlases(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName)))
    const rigEntries = rigAtlases.map((group) => rigAtlasEntry(root, group)).filter(Boolean)
    const rigNames = new Set(rigEntries.map((entry) => entry.name))

    const svgEntries = groupCreatureFiles(rest, (jsonFileName) => readsAsCreatureAtlas(path.join(root, jsonFileName))).filter((group) => !rigNames.has(group.name)).map((group) => {
        const atlas = group.atlas
            ? { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)) }
            : undefined
        const declared = group.atlas ? atlasLegacyVisual(readCreatureAtlas(path.join(root, group.atlas.json))) : undefined
        const legacy = declared ? legacyEntry(declared) : group.svg && atlas ? { path: toAssetUrl(path.join(root, group.svg)), layout: "svg" } : undefined
        return {
            name: group.name,
            label: atlas && legacy ? comparisonLabel(group.name, legacy) : group.name,
            path: group.svg ? toAssetUrl(path.join(root, group.svg)) : atlas?.texture ?? "",
            ...(atlas ? { atlas } : {}),
            ...(legacy ? { legacy } : {}),
        }
    }).filter((item) => item.path)

    return [...svgEntries, ...rigEntries]
}

function collectMonsterRigAtlases() {
    const root = path.resolve(process.cwd(), assetRoots.monsters)
    if (!fs.existsSync(root)) return []

    return groupRigAtlasFiles(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName)))
        .map((group) => rigAtlasEntry(root, group))
        .filter(Boolean)
}

function collectCreatures() {
    return [...collectCharacterCreatures(), ...collectMonsterRigAtlases()].sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }))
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
