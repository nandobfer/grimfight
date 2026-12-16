import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../src/game/creature/visual/LpcSpritesheetLayout.ts"

/** @typedef {{ path: string, layout: "svg" | "lpc", animations?: import("../src/game/creature/visual/LpcSpritesheetLayout.ts").LpcAnimationRow[] }} LegacyVisual */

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
 * An atlas is grouped under the creature it names (`meta.creature`), so a
 * character whose legacy LPC sheet keeps `<name>.png` and whose atlas is `<name>-rig.{png,json}`
 * is still the `<name>` creature.
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => unknown} readAtlas
 * @returns {{ name: string, svg?: string, atlas?: { texture: string, json: string }, legacy?: LegacyVisual }[]}
 */
export function groupCreatureFiles(fileNames, readAtlas) {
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
        if (extension === ".json" && files.has(`${name}.png`)) {
            const data = readAtlas(fileName)
            if (!data) continue
            const entry = group(atlasCreatureName(data) ?? name)
            entry.atlas = { texture: `${name}.png`, json: fileName }
            const legacy = atlasLegacyVisual(data)
            if (legacy) entry.legacy = legacy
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

/** Rows every LPC visual plays; `casting` is optional (the default LPC creatures have none, like `lpcTimingReference`). */
const requiredLpcActions = ["idle", "walking", "attacking1", "attacking2"]
const lpcActions = new Set([...requiredLpcActions, "casting"])

function validLpcRows(rows) {
    if (!Array.isArray(rows)) return false
    const keys = rows.map((row) => row?.key)
    if (new Set(keys).size !== rows.length || !requiredLpcActions.every((key) => keys.includes(key))) return false
    return rows.every((row) => {
        if (!row || !lpcActions.has(row.key) || !Number.isInteger(row.startingFrame) || row.startingFrame < 0 ||
            !Number.isInteger(row.usedFramesPerRow) || row.usedFramesPerRow < 1) return false
        if (row.startingFrame % LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + row.usedFramesPerRow > LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW) return false
        return row.key === "attacking1" || row.key === "attacking2"
            ? Number.isInteger(row.impactFrame) && row.impactFrame >= 1 && row.impactFrame <= row.usedFramesPerRow
            : row.impactFrame === undefined
    })
}

/**
 * Visual a rig atlas replaced, from its `meta.legacy` (path relative to public/assets), or undefined.
 *
 * @param {unknown} data
 * @returns {LegacyVisual | undefined}
 */
export function atlasLegacyVisual(data) {
    const legacy = data && typeof data === "object" ? data.meta?.legacy : undefined
    if (!legacy || typeof legacy.path !== "string" || (legacy.layout !== "svg" && legacy.layout !== "lpc")) return undefined
    const animations = legacy.layout === "lpc" && validLpcRows(legacy.animations) ? legacy.animations : undefined
    return { path: legacy.path, layout: legacy.layout, ...(animations ? { animations } : {}) }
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

/**
 * Rig atlases of a directory that only holds legacy PNG sheets (monsters): `<file>.json` with a
 * sibling `<file>.png` and a creature atlas `meta` naming the creature and the visual it replaced.
 * Legacy sheets alone are not listed (the monster sheets were never in the preview).
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => unknown} readAtlas
 * @returns {{ name: string, atlas: { texture: string, json: string }, legacy: LegacyVisual }[]}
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
        const creature = atlasCreatureName(data)
        if (!legacy || !creature) continue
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
    return fs.existsSync(file) ? { ...legacy, path: toAssetUrl(file) } : undefined
}

function comparisonLabel(name, legacy) {
    return `${name} (${legacy.layout.toUpperCase()} + atlas)`
}

function collectCharacterCreatures() {
    const root = path.resolve(process.cwd(), assetRoots.creatures)
    if (!fs.existsSync(root)) return []

    return groupCreatureFiles(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName))).map((group) => {
        const atlas = group.atlas
            ? { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)) }
            : undefined
        const declared = group.legacy
        const legacy = declared ? legacyEntry(declared) : group.svg && atlas ? { path: toAssetUrl(path.join(root, group.svg)), layout: "svg" } : undefined
        return {
            name: group.name,
            label: atlas && legacy ? comparisonLabel(group.name, legacy) : group.name,
            path: group.svg ? toAssetUrl(path.join(root, group.svg)) : legacy?.path ?? atlas?.texture ?? "",
            ...(atlas ? { atlas } : {}),
            ...(legacy ? { legacy } : {}),
        }
    }).filter((item) => item.path)
}

function collectMonsterRigAtlases() {
    const root = path.resolve(process.cwd(), assetRoots.monsters)
    if (!fs.existsSync(root)) return []

    return groupRigAtlasFiles(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName)))
        .map((group) => {
            const legacy = legacyEntry(group.legacy)
            if (!legacy) return undefined
            return {
                name: group.name,
                label: comparisonLabel(group.name, legacy),
                path: legacy.path,
                atlas: { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)) },
                legacy,
            }
        })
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
