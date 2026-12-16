/// <reference types="vite/client" />

declare const __ASSET_VERSION__: string

declare module "virtual:asset-preview-manifest" {
    export interface PreviewAssetManifestItem {
        name: string
        label: string
        path: string
        /** Rig atlas of a creature (PNG + JSON), compared side by side with its legacy visual in /preview. */
        atlas?: { texture: string; json: string }
        /** Visual the rig atlas replaced (SVG or LPC spritesheet), from the atlas `meta.legacy`. */
        legacy?: {
            path: string
            layout: "svg" | "lpc"
            /** LPC only: the row both legacy attacks play when the class does not use the default LPC attacks. */
            attackRow?: { startingFrame: number; usedFramesPerRow: number; impactFrame: number }
        }
    }

    export interface PreviewAssetManifest {
        creatures: PreviewAssetManifestItem[]
        portraits: PreviewAssetManifestItem[]
        fx: PreviewAssetManifestItem[]
    }

    const manifest: PreviewAssetManifest
    export default manifest
}
