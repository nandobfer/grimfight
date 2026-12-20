import type { Game } from "../../../scenes/Game"
export function normalSource(scene: Game, key: string) {
    const id = key + "-normal"
    if (scene.sys.renderer.type !== 2 || !scene.textures.exists(id)) return
    return scene.textures.get(id).getSourceImage() as HTMLImageElement
}
export function normalLayer(size: number) {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = size
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = "rgb(128,128,255)"
    ctx.fillRect(0, 0, size, size)
    return ctx
}
