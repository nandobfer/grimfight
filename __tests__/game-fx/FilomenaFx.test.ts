import {it,expect,vi} from "vitest"
import {readFileSync} from "node:fs"
import {configureSilk} from "../../src/game/fx/FilomenaCombatGeometry"
import {nest} from "../support/filomena"
import {EventBus} from "../../src/game/tools/EventBus"
import {FilomenaCathedralFx} from "../../src/game/fx/FilomenaCathedralFx"
it("o último abate da Torre completa a abertura em idle e descarta a trama",()=>{
    const {u,enemy,scene}=nest()
    const draw=vi.spyOn(FilomenaCathedralFx.prototype,"draw")
    const destroy=vi.spyOn(FilomenaCathedralFx.prototype,"destroy")
    const before=scene.events.listenerCount("postupdate")
    enemy.health=1
    u.setPoints(100)
    expect(u.castAbility()).toBe(true)
    expect(scene.state).toBe("idle")
    expect(u.web).toBeUndefined()
    EventBus.emit("gamestate","idle")
    draw.mockClear()
    scene.combatClock.advance(500)
    scene.events.emit("postupdate")
    expect(draw).toHaveBeenCalledWith(expect.any(Number),true)
    expect(destroy).not.toHaveBeenCalled()
    scene.combatClock.advance(1000)
    scene.events.emit("postupdate")
    expect(destroy).toHaveBeenCalledOnce()
    expect(scene.events.listenerCount("postupdate")).toBe(before)
})
it("o golpe inicial letal abre a teia sem deixar uma rede vazia",()=>{
    const {u,enemy,scene,add}=nest()
    // An untargetable enemy keeps the round alive after the only eligible victim dies.
    add().canBeTargeted=false
    const draw=vi.spyOn(FilomenaCathedralFx.prototype,"draw")
    const destroy=vi.spyOn(FilomenaCathedralFx.prototype,"destroy")
    enemy.health=1
    u.setPoints(100)
    u.castAbility()
    expect(enemy.active).toBe(false)
    expect(!!u.web).toBe(false)
    expect(scene.state).toBe("fighting")
    expect(u.active&&u.visible).toBe(true)
    expect(draw).toHaveBeenCalled()
    scene.events.emit("gamestate","idle")
    EventBus.emit("gamestate","idle")
    expect(destroy).toHaveBeenCalledOnce()
})
it("limpa a Catedral individual na reconjuração e ao morrer",()=>{
    const {u,scene}=nest()
    const before=scene.events.listenerCount("postupdate")
    u.setPoints(100)
    u.castAbility()
    const old=vi.spyOn(u.web!.fx,"destroy")
    u.castAbility()
    expect(old).toHaveBeenCalledOnce()
    const current=vi.spyOn(u.web!.fx,"destroy")
    u.emit("died")
    expect(current).toHaveBeenCalledOnce()
    expect(u.web).toBeUndefined()
    // The local opening and root sprites have their own lifetime.
    EventBus.emit("gamestate","idle")
    expect(scene.events.listenerCount("postupdate")).toBe(before)
})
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
