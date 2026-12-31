import { it,expect,vi } from "vitest"
import { arena } from "../support/abel"
import { absolutionRadius } from "../../src/game/creature/classes/AbelFormulas"
import { abelEffects } from "../../assets-src/fx/parts/abel"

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
