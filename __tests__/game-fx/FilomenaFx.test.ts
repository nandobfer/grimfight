import {it,expect,vi} from "vitest"
import {readFileSync} from "node:fs"
import {configureSilk} from "../../src/game/fx/FilomenaCombatGeometry"
import {nest} from "../support/filomena"
import {EventBus} from "../../src/game/tools/EventBus"
it("remove fios, marcas, raízes e todos os ouvintes da rodada",()=>{
    const {u,scene,add}=nest()
    add()
    const before=EventBus.listenerCount("gamestate"),updates=scene.events.listenerCount("postupdate")
    u.setPoints(100)
    u.castAbility()
    expect(EventBus.listenerCount("gamestate")).toBeGreaterThan(before)
    scene.events.emit("gamestate","idle")
    EventBus.emit("gamestate","idle")
    expect(EventBus.listenerCount("gamestate")).toBe(before)
    expect(scene.events.listenerCount("postupdate")).toBe(updates)
})
it.each(["dart","spit"])("converte o raio e mantém o núcleo de %s no centro",kind=>{
    const atlas=JSON.parse(readFileSync(`public/assets/particles/rig/filomena-${kind}.json`,"utf8"))
    const {sourceSize,spriteSourceSize:crop}=atlas.frames[`filomena-${kind}-0`]
    const setCircle=vi.fn(),body={displayOriginX:sourceSize.w/2,displayOriginY:sourceSize.h/2,
        scaleX:1,setScale(s:number){this.scaleX=s},setCircle}
    configureSilk(body as unknown as Phaser.Physics.Arcade.Sprite,kind==="spit")
    const [r,x,y]=setCircle.mock.calls[0]
    expect(r*body.scaleX).toBe(kind==="spit"?5:2)
    expect(Math.abs(x+r-(crop.x+crop.w/2))).toBeLessThanOrEqual(.5)
    expect(Math.abs(y+r-(crop.y+crop.h/2))).toBeLessThanOrEqual(.5)
    expect(crop.w*body.scaleX).toBeLessThanOrEqual(18)
})
