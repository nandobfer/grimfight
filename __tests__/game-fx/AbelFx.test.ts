import { it,expect,vi } from "vitest"
import { arena } from "../support/abel"
import { absolutionRadius } from "../../src/game/creature/classes/AbelFormulas"
import { abelEffects } from "../../assets-src/fx/parts/abel"

it("a vida acende venda e elos independentemente da esfera", () => {
    const {a,scene} = arena()
    const sprites = vi.spyOn(scene.add,"sprite")
    const layers = (name:string) => sprites.mock.results.filter((_,i)=>sprites.mock.calls[i][2]===`fx-abel-${name}`).map(r=>r.value)
    const update = () => scene.events.emit("postupdate")
    Object.assign(a,{frame:{name:"idle_down_0"},alpha:1,shield:a.maxHealth*2})
    update()
    expect(layers("veil")).toHaveLength(0)
    a.health /= 2
    update()
    const veil = layers("veil")[0], links = layers("links")
    expect(links).toHaveLength(4)
    const half = veil.alpha
    a.health = 1
    update()
    for (const s of [veil,...links]) expect(s.alpha).toBeGreaterThan(half)
    expect(layers("flail")).toHaveLength(0)
    a.empowered = true
    update()
    expect(layers("flail")).toHaveLength(1)
    a.emit("died")
    for (const s of [veil,...links,...layers("flail")]) expect(s.active).toBe(false)
})

it("cobre o raio de impacto e descarta o efeito na morte", () => {
    const {a,scene} = arena()
    const sprites = vi.spyOn(scene.add,"sprite")
    a.empowered = true
    a.landAttack()
    const i = sprites.mock.calls.findIndex(args=>args[2]==="fx-abel-impact")
    const effect = sprites.mock.results[i].value
    expect(abelEffects.find(r=>r.id==="abel-impact")!.width).toBeGreaterThanOrEqual(2*absolutionRadius)
    const destroy = vi.spyOn(effect,"destroy")
    a.emit("died")
    expect(destroy).toHaveBeenCalledOnce()
})
