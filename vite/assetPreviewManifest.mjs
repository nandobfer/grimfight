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
 * a matching PNG and creature atlas JSON exist, the
 * rig atlas. Lone JSON or PNG files (legacy sheets such as archer.json) are not atlases.
 *
 * An atlas is grouped under the creature it names (`meta.creature`), so a
 * character whose legacy LPC sheet keeps `<name>.png` and whose atlas is `<name>-rig.{png,json}`
 * is still the `<name>` creature.
 *
 * @param {string[]} fileNames
 * @param {(jsonFileName: string) => unknown} readAtlas
 * @returns {{ name: string, svg?: string, atlas?: { texture: string, json: string }, legacy?: { path: string, layout: "svg" | "lpc", attack?: object } }[]}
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

/**
 * Visual a rig atlas replaced, from its `meta.legacy` (path relative to public/assets), or undefined.
 * `attacks` (LPC rows the class plays as its attacks) is kept only when both rows are well formed,
 * and `casting` (the LPC row the class extracts as its casting loop) only when it is well formed.
 *
 * @param {unknown} data
 * @returns {{ path: string, layout: "svg" | "lpc", attacks?: LegacyAttackRows, casting?: LegacyLoopRow } | undefined}
 */
export function atlasLegacyVisual(data) {
    const legacy = data && typeof data === "object" ? data.meta?.legacy : undefined
    if (legacy?.layout === "procedural" && data.meta.creature === "slime") return { layout: "procedural" }
    if (!legacy || typeof legacy.path !== "string" || (legacy.layout !== "svg" && legacy.layout !== "lpc")) return undefined
    const attacks = legacy.layout === "lpc" ? legacyAttackRows(legacy.attacks) : undefined
    const casting = legacy.layout === "lpc" ? legacyLoopRow(legacy.casting) : undefined
    return {
        path: legacy.path,
        layout: legacy.layout,
        ...(legacy.attack ? { attack: legacy.attack } : {}),
        ...(attacks ? { attacks } : {}),
        ...(casting ? { casting } : {}),
    }
}

/**
 * @typedef {{ startingFrame: number, usedFramesPerRow: number }} LegacyLoopRow
 */

/**
 * @param {unknown} row
 * @returns {LegacyLoopRow | undefined}
 */
function legacyLoopRow(row) {
    if (!row || typeof row !== "object") return undefined
    const { startingFrame, usedFramesPerRow } = /** @type {Record<string, unknown>} */ (row)
    if (typeof startingFrame !== "number" || typeof usedFramesPerRow !== "number") return undefined
    const valid = Number.isInteger(startingFrame) && startingFrame >= 0 && Number.isInteger(usedFramesPerRow) && usedFramesPerRow > 0
    return valid ? { startingFrame, usedFramesPerRow } : undefined
}

/**
 * @typedef {{ startingFrame: number, usedFramesPerRow: number, impactFrame: number }} LegacyAttackRow
 * @typedef {{ attacking1: LegacyAttackRow, attacking2: LegacyAttackRow }} LegacyAttackRows
 */

/**
 * @param {unknown} row
 * @returns {LegacyAttackRow | undefined}
 */
function legacyAttackRow(row) {
    if (!row || typeof row !== "object") return undefined
    const { startingFrame, usedFramesPerRow, impactFrame } = /** @type {Record<string, unknown>} */ (row)
    if (typeof startingFrame !== "number" || typeof usedFramesPerRow !== "number" || typeof impactFrame !== "number") return undefined
    const valid =
        Number.isInteger(startingFrame) &&
        startingFrame >= 0 &&
        Number.isInteger(usedFramesPerRow) &&
        usedFramesPerRow > 0 &&
        Number.isInteger(impactFrame) &&
        impactFrame >= 1 &&
        impactFrame <= usedFramesPerRow
    return valid ? { startingFrame, usedFramesPerRow, impactFrame } : undefined
}

/**
 * @param {unknown} attacks
 * @returns {LegacyAttackRows | undefined}
 */
function legacyAttackRows(attacks) {
    if (!attacks || typeof attacks !== "object") return undefined
    const rows = /** @type {Record<string, unknown>} */ (attacks)
    const attacking1 = legacyAttackRow(rows.attacking1)
    const attacking2 = legacyAttackRow(rows.attacking2)
    return attacking1 && attacking2 ? { attacking1, attacking2 } : undefined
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
 * @returns {{ name: string, atlas: { texture: string, json: string }, legacy: { path: string, layout: "svg" | "lpc", attacks?: LegacyAttackRows, casting?: LegacyLoopRow } }[]}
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
        if (!legacy || !creature || (base !== creature && base !== `${creature}-rig`)) continue
        if (legacy.layout === "procedural" && base !== `${creature}-rig`) continue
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
    if (legacy.layout === "procedural") return legacy
    const file = path.resolve(process.cwd(), "public/assets", legacy.path)
    if (!fs.existsSync(file)) return undefined
    const entry = { path: toAssetUrl(file), layout: legacy.layout, ...(legacy.attacks ? { attacks: legacy.attacks } : {}), ...(legacy.casting ? { casting: legacy.casting } : {}) }
    const attack = legacy.attack
    if (!attack) return entry
    const attackFile = path.resolve(process.cwd(), "public/assets", attack.path)
    return { ...entry, attack: { ...attack, path: toAssetUrl(attackFile) } }
}

function comparisonLabel(name, legacy) {
    return `${name} (${legacy.layout.toUpperCase()} + atlas)`
}

const helynaFormLabels = { druid_bear: "Urso de Helyna", druid_cat: "Onça de Helyna" }

function collectCharacterCreatures() {
    const root = path.resolve(process.cwd(), assetRoots.creatures)
    if (!fs.existsSync(root)) return []

    return groupCreatureFiles(fileNamesIn(root), (jsonFileName) => readCreatureAtlas(path.join(root, jsonFileName))).map((group) => {
        const data = group.atlas ? readCreatureAtlas(path.join(root, group.atlas.json)) : undefined
        const drawMargin = Math.max(0, ...Object.values(data?.clips ?? {}).map((clip) => -Math.min(clip.drawArea?.x ?? 0, clip.drawArea?.y ?? 0)))
        const atlas = group.atlas
            ? { texture: toAssetUrl(path.join(root, group.atlas.texture)), json: toAssetUrl(path.join(root, group.atlas.json)), ...(drawMargin ? { drawMargin } : {}) }
            : undefined
        const declared = group.legacy
        const name = (data?.meta?.formOf === "helyna" ? helynaFormLabels[group.name] : undefined) ?? group.name
        const legacy = declared ? legacyEntry(declared) : group.svg && atlas ? { path: toAssetUrl(path.join(root, group.svg)), layout: "svg" } : undefined
        return {
            name: group.name,
            label: atlas && legacy ? comparisonLabel(name, legacy) : name,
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
                path: legacy.path ?? toAssetUrl(path.join(root, group.atlas.texture)),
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
