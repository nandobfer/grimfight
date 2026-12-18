import type { PreviewAsset } from "./previewAssets"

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

export type CompareSource =
    { kind: "atlas"; key: string; label: string; texture: string; json: string }

export function compareSources(asset: PreviewAsset): CompareSource[] {
    return (asset.pilots ?? [asset]).flatMap((rig): CompareSource[] => rig.atlas ? [{
        kind: "atlas", key: `preview-compare-atlas-${rig.name}`, label: asset.pilots ? rig.name : "rig",
        texture: rig.atlas.texture, json: rig.atlas.json,
    }] : [])
}

export function compareTitle(asset: PreviewAsset, zoom: number): string {
    if (asset.pilots?.length) return `pilotos do rig: ${asset.pilots.map((pilot) => pilot.name).join(" | ")}  ·  ${zoom}x`
    return `${asset.name} (atlas)  ·  ${zoom}x`
}
