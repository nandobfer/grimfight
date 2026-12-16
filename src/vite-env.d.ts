/// <reference types="vite/client" />

declare const __ASSET_VERSION__: string

declare module "virtual:asset-preview-manifest" {
    export interface PreviewAssetManifestItem {
        name: string
        label: string
        path: string
        /** Rig atlas of a creature (PNG + JSON), compared side by side with its SVG in /preview. */
        atlas?: { texture: string; json: string }
    }

    export interface PreviewAssetManifest {
        creatures: PreviewAssetManifestItem[]
        portraits: PreviewAssetManifestItem[]
        fx: PreviewAssetManifestItem[]
    }

    const manifest: PreviewAssetManifest
    export default manifest
}
