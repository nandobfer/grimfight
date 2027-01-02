import {afterEach,expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {active} from "../../src/game/creature/classes/remulo/GeneticMemory"
import {pendingCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {replayFields} from "../../src/game/creature/classes/remulo/GeneticMemory"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import type {Creature} from "../../src/game/creature/Creature"
import {EventBus} from "../../src/game/tools/EventBus"

afterEach(()=>vi.unstubAllGlobals())
it("reutiliza Penitência e Empunhadura Dupla sem consumir duas vezes o sacrifício",()=>{
    const {add,scene,enemy}=battle()
    const clock={nowMs:1,frameDeltaMs:0}
    Object.assign(scene,{combatClock:clock})
    const r=add("remulo") as Remulo
    r.manaPerSecond=0
    r.target=enemy
    for(const name of ["abel","kirido"])r.memory.entries.push({name,id:name,placement:"front",visual:name,hp:0,ad:0,ap:0,casts:0,roll:1})
    const advance=()=>{
        clock.frameDeltaMs=r.memory.wait
        clock.nowMs+=clock.frameDeltaMs
        r.selfUpdate(clock.frameDeltaMs)
    }
    for(let i=0;i<2;i++){
        const hp=r.health,shield=r.shield
        expect(r.castAbility()).toBe(true)
        advance()
        expect(r.health).toBeLessThan(hp)
        expect(r.shield-shield).toBeCloseTo(hp-r.health)
        advance()
        expect(r.memory.entries[1].dual).toBeGreaterThan(0)
        const hits=vi.spyOn(r,"onAttackLand")
        const damage=vi.spyOn(enemy,"takeDamage")
        r.landAttack()
        expect(hits).toHaveBeenCalledTimes(2)
        expect(damage.mock.calls.some(c=>c[2]==="holy")).toBe(true)
        expect(r.memory.entries[0].armed).toBe(false)
        hits.mockRestore()
        damage.mockRestore()
        advance()
        expect(r.memory.busy).toBe(false)
        clock.nowMs+=r.captureMemory().vortex
    }
    r.emit("disengaged")
})
it.each(active)("inicia e encerra %s sem trocar o combatente",name=>{
    const listeners=EventBus.listenerCount("gamestate")
    const {add,enemy,scene}=battle()
    Object.assign(scene,{combatClock:{nowMs:1,frameDeltaMs:350},audioDirector:undefined,walls:{getChildren:()=>[]}})
    Object.assign(scene.playerTeam.minions,{activeTraits:[]})
    Object.assign(Phaser.Math,{Easing:{Quadratic:{Out:(v:number)=>v*(2-v)}},Linear:(a:number,b:number,t:number)=>a+(b-a)*t})
    Object.assign(Phaser.Math.RND,{frac:()=>.5})
    Object.assign(Phaser.Math.Angle,{RotateTo:(_a:number,b:number)=>b})
    if(name==="melisandre")vi.stubGlobal("Phaser",new Proxy(Phaser,{get:(p,k)=>k==="Utils"?{Array:{Shuffle:(a:unknown[])=>a}}:Reflect.get(p,k)}))
    const r=add("remulo") as Remulo
    Object.assign(r,{frame:{name:"idle"},anims:{stop:vi.fn(),play:vi.fn(),get:()=>undefined}})
    r.target=enemy
    r.manaPerSecond=0
    r.health/=2
    r.memory.entries.push({id:name,name,visual:name,placement:"back",hp:1,ad:1,ap:1,casts:0,roll:20})
    const original=[r.team,r.id,r.name,r.level,r.mana,r.items,r.control]
    expect(r.castAbility()).toBe(true)
    r.selfUpdate(350)
    expect(r.memory.current?.name).toBe(name)
    const ids=new Map<Creature,string>([[r,r.id],[enemy,enemy.id]])
    r.bindReplayIds(ids,r.id)
    const snapshot=pendingCombat(r,ids,1)
    for(const row of snapshot.replays??[])for(const key of Object.keys(row.action))
        expect(replayFields[name]).toContain(key)
    expect(JSON.stringify(snapshot)).toBeTruthy()
    r.emit("disengaged")
    expect([r.team,r.id,r.name,r.level,r.mana,r.items,r.control]).toEqual(original)
    scene.events.emit("gamestate","idle")
    EventBus.emit("gamestate","idle")
    scene.events.emit("shutdown")
    for(const unit of [...scene.playerTeam.getChildren(true),...scene.enemyTeam.getChildren(true)])unit.destroy()
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
})
