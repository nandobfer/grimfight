import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { assetPreviewManifest } from "../../vite/assetPreviewManifest.mjs"

it("exposes exactly the FX rig catalog as versioned atlas pairs", () => {
    const plugin = assetPreviewManifest()
    const source = plugin.load(plugin.resolveId("virtual:asset-preview-manifest"))
    for (const { id } of effects) {
        expect(source).toContain(`/particles/rig/${id}.png?`)
        expect(source).toContain(`/particles/rig/${id}.json?`)
    }
    expect(source).not.toMatch(/particles\/[^/]+\.svg/)
})
