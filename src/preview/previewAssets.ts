import manifest from "virtual:asset-preview-manifest"
import type { PreviewAssetType } from "./previewRoute"
import type { PreviewLegacyLayout } from "./previewCompare"
import type { LegacyClassAttack } from "../game/creature/visual/LegacyClassAttacks"
import { pilotsPreviewAsset } from "./previewSources"

export interface PreviewAsset {
    type: PreviewAssetType
    name: string
    label: string
    path: string
    /** Creature rig atlas; with a `legacy` visual too, the preview compares both side by side. */
    atlas?: { texture: string; json: string }
    /** Visual the rig atlas replaced (SVG or LPC spritesheet), and the single attack its class played instead of the layout's attack rows. */
    legacy?: { path: string; layout: PreviewLegacyLayout; attack?: LegacyClassAttack }
    /** Pilots view: every rig atlas next to each other. */
    pilots?: PreviewAsset[]
}

export function isCreatureComparison(asset: PreviewAsset): boolean {
    return asset.type === "creature" && Boolean(asset.atlas) && Boolean(asset.legacy)
}

export function isPilotsPreview(asset: PreviewAsset): boolean {
    return asset.type === "creature" && Boolean(asset.pilots?.length)
}

export const previewAssetLabels: Record<PreviewAssetType, string> = {
    creature: "Creatures",
    portrait: "Portraits",
    fx: "FX",
}

const creatureAssets: PreviewAsset[] = manifest.creatures.map((asset) => ({ ...asset, type: "creature" }))
const pilots = pilotsPreviewAsset(creatureAssets)
const creatures: PreviewAsset[] = pilots ? [...creatureAssets, pilots] : creatureAssets
const portraits: PreviewAsset[] = manifest.portraits.map((asset) => ({ ...asset, type: "portrait" }))
const fx: PreviewAsset[] = manifest.fx.map((asset) => ({ ...asset, type: "fx" }))

export const previewAssets: Record<PreviewAssetType, PreviewAsset[]> = {
    creature: creatures,
    portrait: portraits,
    fx,
}

export function findPreviewAsset(type: PreviewAssetType, name: string): PreviewAsset | undefined {
    return previewAssets[type].find((asset) => asset.name === name)
}

export function getFirstPreviewAsset(type: PreviewAssetType): PreviewAsset | undefined {
    return previewAssets[type][0]
}

export function getFirstAvailablePreviewAsset(): PreviewAsset | undefined {
    return getFirstPreviewAsset("creature") ?? getFirstPreviewAsset("portrait") ?? getFirstPreviewAsset("fx")
}
