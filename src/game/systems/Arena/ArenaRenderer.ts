import type { Game } from "../../scenes/Game"
import type { ArenaGeometry } from "./ArenaGeometry"
import type { compose } from "./ArenaComposition"
import { canvasSize, paintArena } from "./ArenaCanvas"

export function renderArena(scene: Game, a: ArenaGeometry, key: string, plan: ReturnType<typeof compose>) {
    const atlas = scene.textures.get(plan.theme.id)
    const image = atlas.getSourceImage() as HTMLImageElement
    const { width, height } = canvasSize(a)
    const texture = scene.textures.createCanvas(key, width, height)
    if (!texture) throw Error("Falha ao criar cenário.")
    try {
        paintArena(texture.context, image, name => atlas.get(name), a, plan)
        texture.refresh()
        return scene.add.image(a.x, a.y, key).setDisplaySize(a.width, a.height).setDepth(-2).setPipeline("Light2D")
    } catch (e) {
        scene.textures.remove(key)
        throw e
    }
}
