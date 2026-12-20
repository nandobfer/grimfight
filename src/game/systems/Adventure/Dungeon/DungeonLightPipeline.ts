import Phaser from "phaser"
import { dungeonShader } from "./DungeonLightShader"
import type { DungeonShadowAtlas } from "./DungeonShadowAtlas"
export class DungeonLightPipeline extends Phaser.Renderer.WebGL.Pipelines.LightPipeline {
    atlas?: DungeonShadowAtlas
    constructor(game: Phaser.Game, renderer: Phaser.Renderer.WebGL.WebGLRenderer) {
        super({ game, fragShader: dungeonShader(renderer.pipelines.get("Light2D").config.fragShader!) })
    }
    override onRender(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera) {
        super.onRender(scene, camera)
        this.set1i("uShadow", 2)
        const atlas = this.atlas
        if (!atlas) {
            this.set1i("uLightCount", 0)
            return
        }
        // Phaser's declaration omits the distance wrapper returned by LightManager.
        const lights = scene.lights.getLights(camera) as unknown as { light: Phaser.GameObjects.Light }[]
        const { width, height } = atlas.texture.source[0]
        lights.forEach(({ light }, i) => {
            const slot = atlas.slots.get(light)
            if (!slot) {
                this.set1f(`uLights[${i}].intensity`, 0)
                return
            }
            this.set1f(`uLights[${i}].radius`, slot.source.radius)
            this.set4f(
                `uLights[${i}].region`,
                (slot.left + light.x / atlas.step) / width,
                (slot.top + light.y / atlas.step) / height,
                1 / (atlas.step * width),
                1 / (atlas.step * height),
            )
        })
    }
    override onBeforeFlush() {
        if (this.atlas) this.bindTexture(this.atlas.texture.source[0].glTexture!, 2)
    }
}
