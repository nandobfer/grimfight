import manifest from "virtual:asset-preview-manifest"
import type { PreviewAssetType } from "./previewRoute"
import { pilotsPreviewAsset } from "./previewSources"

export interface PreviewAsset {
    type: PreviewAssetType
    name: string
    label: string
    path: string
    atlas?: { texture: string; json: string; drawMargin?: number }
    /** Pilots view: every rig atlas next to each other. */
    pilots?: PreviewAsset[]
}

export function isCreatureComparison(asset: PreviewAsset): boolean {
    return asset.type === "creature" && Boolean(asset.atlas)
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
