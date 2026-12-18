import type { Game } from "../../scenes/Game"
import type { GraphicsProfile } from "../Graphics/GraphicsQuality"
import { FireEffect } from "../../fx/FireEffect"
import { TorchLighting } from "../../fx/TorchLighting"
import { RNG } from "../../tools/RNG"
import type { ArenaGeometry } from "./ArenaGeometry"
import { arenaAnchors } from "./ArenaAnchors"
import { compose, compositionKey } from "./ArenaComposition"
import { renderArena } from "./ArenaRenderer"
import { ArenaAtmosphere } from "./ArenaAtmosphere"
import { resolveTheme, type ArenaAppearance } from "./ArenaThemeRegistry"
import { validatePieces } from "./ArenaTheme"

export class ArenaRig {
    timerOffset = 0
    private current?: { key: string; image: Phaser.GameObjects.Image; fx: ArenaAtmosphere }
    private torches: FireEffect[] = []
    private lighting?: TorchLighting
    private random!: RNG
    private readonly scene: Game
    private readonly geometry: ArenaGeometry
    constructor(scene: Game, geometry: ArenaGeometry) {
        this.scene = scene
        this.geometry = geometry
    }
    validate(v: ArenaAppearance) {
        const theme = resolveTheme(v)
        const atlas = this.scene.textures.get(theme.id)
        validatePieces(theme, (frame) => atlas.has(frame))
    }
    apply(v: ArenaAppearance) {
        const key = compositionKey(this.geometry, v)
        if (this.current?.key === key) return this.current.image
        this.validate(v)
        const plan = compose(this.geometry, v)
        const image = renderArena(this.scene, this.geometry, key, plan)
        let fx: ArenaAtmosphere | undefined
        try {
            fx = new ArenaAtmosphere(this.scene, plan)
            if (this.scene.graphicsQuality) fx.applyGraphicsProfile(this.scene.graphicsQuality.profile)
        } catch (e) {
            fx?.dispose()
            image.destroy()
            this.scene.textures.remove(key)
            throw e
        }
        this.clearRoom()
        this.timerOffset = plan.theme.crown ? plan.anchors.timerBesideThrone : 0
        this.random = new RNG(v.seed ^ 0x1ac9)
        this.current = { key, image, fx }
        return image
    }
    light() {
        if (this.lighting) return
        this.torches = arenaAnchors(this.geometry).torches.map(({ x, y }) => new FireEffect(this.scene, x, y).setDepth(-1.5))
        this.lighting = new TorchLighting(this.scene.time, this.torches, () => this.random.next())
    }
    applyGraphicsProfile(profile: GraphicsProfile) {
        this.lighting?.applyGraphicsProfile(profile)
        this.current?.fx.applyGraphicsProfile(profile)
    }
    private clearRoom() {
        if (!this.current) return
        const { fx, image, key } = this.current
        this.current = undefined
        fx.dispose()
        image.destroy()
        this.scene.textures.remove(key)
    }
    dispose() {
        this.clearRoom()
        this.lighting?.dispose()
        this.lighting = undefined
        for (const torch of this.torches) torch.destroy()
        this.torches = []
    }
}
