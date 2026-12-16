/**
 * What the /preview comparison draws in each cell (GRI-36). Pure: a creature with a rig atlas
 * shows its legacy visual and its atlas; the pilots view shows every rig atlas side by side.
 */
import type { PreviewAsset } from "./previewAssets"
import { legacyLayoutLabel, type PreviewLegacyLayout } from "./previewCompare"
import type { LpcAnimationSet } from "../game/creature/visual/LpcSpritesheetLayout"

/** Name (route `/preview/creature-pilotos`) of the view that puts every rig atlas side by side. */
export const PILOTS_PREVIEW_NAME = "pilotos"

/** Pilots view over the creatures that have a rig atlas (needs at least two to compare). */
export function pilotsPreviewAsset(creatures: readonly PreviewAsset[]): PreviewAsset | undefined {
    const pilots = creatures.filter((asset) => asset.atlas)
    if (pilots.length < 2) return undefined
    return {
        type: "creature",
        name: PILOTS_PREVIEW_NAME,
        label: `pilotos (${pilots.map((asset) => asset.name).join(", ")})`,
        path: "",
        pilots,
    }
}

/** One column of sprites in every cell: a legacy spritesheet or a rig atlas. */
export type CompareSource =
    | { kind: "legacy"; key: string; label: string; path: string; layout: PreviewLegacyLayout; animationSet?: LpcAnimationSet }
    | { kind: "atlas"; key: string; label: string; texture: string; json: string }

/** Sprites per cell: legacy + atlas for a comparison, one atlas per pilot for the pilots view. */
export function compareSources(asset: PreviewAsset): CompareSource[] {
    if (asset.pilots?.length) {
        return asset.pilots.flatMap((pilot): CompareSource[] =>
            pilot.atlas ? [{ kind: "atlas", key: `preview-compare-atlas-${pilot.name}`, label: pilot.name, texture: pilot.atlas.texture, json: pilot.atlas.json }] : []
        )
    }
    const sources: CompareSource[] = []
    if (asset.legacy) {
        sources.push({
            kind: "legacy",
            key: `preview-compare-legacy-${asset.name}`,
            label: "atual",
            path: asset.legacy.path,
            layout: asset.legacy.layout,
            ...(asset.legacy.animationSet ? { animationSet: asset.legacy.animationSet } : {}),
        })
    }
    if (asset.atlas) {
        sources.push({ kind: "atlas", key: `preview-compare-atlas-${asset.name}`, label: "novo", texture: asset.atlas.texture, json: asset.atlas.json })
    }
    return sources
}

export function compareTitle(asset: PreviewAsset, zoom: number): string {
    if (asset.pilots?.length) return `pilotos do rig: ${asset.pilots.map((pilot) => pilot.name).join(" | ")}  ·  ${zoom}x`
    const legacy = asset.legacy ? legacyLayoutLabel(asset.legacy.layout) : "legado"
    return `${asset.name}: atual (${legacy}) | novo (atlas)  ·  ${zoom}x`
}
