import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {EventEmitter} from "node:events"
import type {Remulo} from "../../src/game/creature/classes/Remulo"

it("acompanha após a física sem refazer sprites e termina sem ouvintes",()=>{
    const {scene,add,u}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter()})
    const r=add("remulo") as Remulo
    Object.assign(scene.add,{text:scene.add.text})
    const sprites=vi.spyOn(scene.add,"sprite")
    const text=vi.spyOn(scene.add,"text")
    const count=()=>scene.events.listenerCount("postupdate")
    const before=count()
    u.health=0
    u.die()
    expect(text.mock.calls.at(-1)?.[2]).toBe("Assimilou Godric")
    expect(count()).toBe(before+1)
    const echo=sprites.mock.results.at(-1)!.value as Phaser.GameObjects.Sprite
    const drawn=sprites.mock.calls.length
    clock.nowMs+=220
    for(let i=1;i<=5;i++){
        scene.events.emit("update",clock.nowMs,16)
        r.setPosition(i*10,i*20).setScale(i).setDepth(i*2)
        scene.events.emit("postupdate")
        expect([echo.x,echo.y,echo.scale,echo.depth]).toEqual([r.x,r.y,r.scale,r.depth+3])
        clock.nowMs+=16
    }
    expect(sprites.mock.calls.length).toBe(drawn)
    clock.nowMs+=1000
    scene.events.emit("postupdate")
    expect(echo.active).toBe(false)
    expect(count()).toBe(before)
    expect(r.assimilationState()).toEqual([])
})
