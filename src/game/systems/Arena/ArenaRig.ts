import type { Game } from "../../scenes/Game"
import type { GraphicsProfile } from "../Graphics/GraphicsQuality"
import type { ArenaGeometry } from "./ArenaGeometry"
import { compose, compositionKey } from "./ArenaComposition"
import { renderArena } from "./ArenaRenderer"
import { ArenaAtmosphere } from "./ArenaAtmosphere"
import { resolveTheme, type ArenaAppearance } from "./ArenaThemeRegistry"
import { validatePieces } from "./ArenaTheme"

export class ArenaRig {
    riverCenters: readonly {x:number;y:number}[]=[]
    timerOffset = 0
    private current?: { key: string; image: Phaser.GameObjects.Image; fx: ArenaAtmosphere }
    private readonly scene: Game
    private readonly geometry: ArenaGeometry
    constructor(scene: Game, geometry: ArenaGeometry) {
        this.scene = scene
        this.geometry = geometry
    }
    validate(v: ArenaAppearance) {
        const theme = resolveTheme(v)
        const atlas = this.scene.textures.get(theme.id)
        validatePieces(theme, (frame,size) => atlas.has(frame)&&(!size||atlas.get(frame).cutWidth===size*2&&atlas.get(frame).cutHeight===size*2))
    }
    apply(v: ArenaAppearance, bind?: (theme:ReturnType<typeof resolveTheme>)=>void) {
        const key = compositionKey(this.geometry, v)
        this.validate(v)
        if (this.current?.key === key) return this.current.image
        const plan = compose(this.geometry, v, this.scene.usesBoard !== false)
        const image = renderArena(this.scene, this.geometry, key, plan)
        let fx: ArenaAtmosphere | undefined
        try {
            fx = new ArenaAtmosphere(this.scene, plan)
            if (this.scene.graphicsQuality) fx.applyGraphicsProfile(this.scene.graphicsQuality.profile)
            bind?.(plan.theme)
        } catch (e) {
            fx?.dispose()
            image.destroy()
            this.scene.textures.remove(key)
            throw e
        }
        this.clearRoom()
        this.riverCenters=plan.effects.filter(p=>p.frame===plan.theme.river)
            .map(p=>({x:p.x+p.w/2,y:p.y+p.h/2}))
        this.timerOffset = plan.theme.crown ? plan.anchors.timerBesideThrone : 0
        this.current = { key, image, fx }
        return image
    }
    applyGraphicsProfile(profile: GraphicsProfile) {
        this.current?.fx.applyGraphicsProfile(profile)
    }
    private clearRoom() {
        if (!this.current) return
        const { fx, image, key } = this.current
        this.current = undefined
        this.riverCenters=[]
        fx.dispose()
        image.destroy()
        this.scene.textures.remove(key)
    }
    dispose() {
        this.clearRoom()
    }
}
