import { createCombatArena } from './combatArena'
import { expect, it, onTestFinished, vi } from "vitest"
import { committedAtlasJson } from "./creatureWorld"
import { DamageChart } from "../../src/game/tools/DamageChart"
import { encounterTargetCR } from "../../src/game/tools/EncounterPlan"
import { Game } from "../../src/game/scenes/Game"
import { HolyHit } from "../../src/game/fx/HolyHit"
import { LudensTempest } from "../../src/game/systems/Items/artifact/LudensTempest"
import { position, rites, riteDamage } from "../../src/game/creature/classes/LastRites"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { bodiesOverlap, placedBody } from "../../src/game/systems/MonsterAttacks/TowerStrikePlacement"
import type { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from '../../src/game/creature/CharacterRegistry'
import { Cassio } from '../../src/game/creature/classes/Cassio'
import { MonsterRegistry } from '../../src/game/creature/monsters/MonsterRegistry'
import { LastRitesFx } from '../../src/game/fx/LastRitesFx'
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { Rect } from "../../src/game/systems/Adventure/AdventureTypes"
export function setup() {
    const arena = createCombatArena()
    const {scene,addPlayer,addEnemy} = arena
    let elapsed = 0
    const frame = (delta=16) => {
        elapsed += delta
        arena.frame(delta)
    }
    const fx: LastRitesFx[] = []
    onTestFinished(()=>{ for(const effect of fx) if(effect.active) effect.destroy() })
    Object.assign(scene,{events:new Phaser.Events.EventEmitter(),perRoundFx:{add:(v:LastRitesFx)=>fx.push(v)}})
    const u = addPlayer(CharacterRegistry.create('cassio',scene,'1') as Cassio,100,100)
    const t = addEnemy(MonsterRegistry.create('skeleton',scene),250,100)
    t.maxHealth=t.health=5000
    t.moveLocked=true
    t.attackLocked=true
    const charge = () => {
        for(let i=0;i<300 && !u.ritual;i++) frame(50)
        if(!u.ritual) throw Error(`No cast: ${u.mana}/${u.maxMana}, ${u.health} HP`)
    }
    return {...arena,u,t,fx,charge,frame,now:()=>elapsed}
}

export function adventure() {
    const a=setup()
    const encounter=new AdventureEncounter("room","guest")
    const walls:Rect[]=[]
    Object.defineProperty(a.scene,"usesBoard",{value:false})
    const control=new AdventureController(a.u,encounter,walls)
    a.u.control=control
    a.t.control=Object.assign(new AdventureController(a.t,encounter,walls),{encounterGroup:"pack",engaged:true})
    return {...a,control,encounter,walls}
}

export function atlasBody(unit: Creature) {
    const atlas = committedAtlasJson(`${unit.name}-atlas-data`) as {frames: Record<string,{sourceSize:{w:number;h:number}}>}
    const {w,h} = atlas.frames.idle_down_0.sourceSize
    expect([w,h]).toEqual([64,64])
    unit.setOrigin(.5,.75)
    Object.assign(unit.body,{sourceWidth:w,sourceHeight:h,width:w*unit.scaleX,height:h*unit.scaleY,offset:{x:0,y:0}})
}

export function observeRites(a: ReturnType<typeof setup>, echo: boolean) {
    const {scene,u,playerTeam} = a
    const chart = new DamageChart(playerTeam)
    Object.assign(playerTeam,{damageChart:chart})
    scene.onHitFx = Game.prototype.onHitFx
    class Layer extends Phaser.GameObjects.Sprite {
        text = ""
        setText(value:string) { this.text=value; return this }
        setShadow() { return this }
        override setBlendMode() { return this }
    }
    const labels: (Phaser.GameObjects.Sprite & {layers:Layer[]})[] = []
    Object.assign(scene.add,{
        text:()=>new Layer(scene,0,0,"text"),
        container:(x:number,y:number,layers:Layer[])=>{
            const label=Object.assign(new Phaser.GameObjects.Sprite(scene,x,y,"label"),{layers})
            labels.push(label)
            return label
        }
    })
    if(echo) {
        Object.assign(scene,{inventoryBag:undefined})
        Object.assign(scene.add,{
            image:(x:number,y:number,key:string)=>new Phaser.GameObjects.Sprite(scene,x,y,key),
            rectangle:()=>Object.assign(new Phaser.GameObjects.Sprite(scene,0,0,"border"),{setStrokeStyle(){return this}}),
        })
        u.equipItem(new LudensTempest(scene),true)
        u.refreshStats()
    }
    onTestFinished(()=>chart.dispose())
    const total=(name:string)=>chart.ledger.snapshot().damage.find(d=>d.character.id===u.id)?.details.find(s=>s.name===name)?.total ?? 0
    return {chart,labels,total}
}

/** Same natural mana cycle and damage pipeline in both modes. */
export function riteCases(create: typeof setup) {
    it("finds the narrow landing between rays along the boss's left edge",()=>{
        const {u,t,scene,addPlayer,charge,frame}=create()
        scene.arenaBounds={left:0,top:0,right:262,bottom:192}
        atlasBody(u)
        u.teleportTo(32,48)
        t.setScale(3)
        atlasBody(t)
        t.teleportTo(166,144)
        const blocker=addPlayer(MonsterRegistry.create("skeleton",scene),32,116)
        atlasBody(blocker)
        blocker.moveLocked=blocker.attackLocked=blocker.manaLocked=true
        charge()
        t.facing="right"
        const move=vi.spyOn(u,"teleportTo")
        frame(rites.hidden)
        expect(move).toHaveBeenCalledOnce()
        expect(position(u)).not.toEqual({x:32,y:48})
        expect(u.x).toBeGreaterThanOrEqual(32)
        expect(u.x).toBeLessThanOrEqual(38)
        expect(u.y).toBeGreaterThanOrEqual(48)
        expect(u.y).toBeLessThanOrEqual(52)
        expect(t.health).toBeLessThan(t.maxHealth)
        frame(rites.exposed)
    })
    for(const echo of [false,true]) it.each(["boss","common","larger","blocked","surrounded","corner","return"])(
        `two rites: %s, Echo Tempest=${echo}`, scenario=>{
        const a=create()
        const {scene,u,t,fx,frame,charge,addPlayer,addEnemy}=a
        u.levelUpTo(3)
        u.refreshStats()
        if(scenario==="boss" || scenario==="larger") {
            t.makeBoss(encounterTargetCR(scenario==="boss"?30:300))
            t.refreshStats()
        }
        t.maxHealth=20000
        t.health=10000
        atlasBody(u)
        atlasBody(t)
        const origin=position(u)
        t.teleportTo(320,100)
        t.facing="left"
        if(scenario==="corner") Object.assign(scene.arenaBounds,{right:352,top:52})
        const {chart,labels,total}=observeRites(a,echo)
        const casts=vi.fn(a.now)
        u.on("cast",casts)
        const times:number[]=[]
        const damage=t.takeDamage.bind(t)
        const hits=vi.spyOn(t,"takeDamage").mockImplementation((...args)=>{
            times.push(a.now())
            return damage(...args)
        })
        const rolls=vi.spyOn(u,"calculateDamage")
        const moves=vi.spyOn(u,"teleportTo")
        const block=(x:number,y:number)=>{
            const ally=addPlayer(MonsterRegistry.create("skeleton",scene),x,y)
            atlasBody(ally)
            ally.moveLocked=ally.attackLocked=ally.manaLocked=true
            return ally
        }
        if(scenario==="surrounded"){
            const other=addEnemy(MonsterRegistry.create("skeleton",scene),100,350)
            other.control=t.control
            other.moveLocked=other.attackLocked=true
        }
        const checkSafe=()=>{
            const e=bodyExtentsOf(u), b=scene.arenaBounds
            expect(u.x-e.left>=b.left && u.x+e.right<=b.right && u.y-e.top>=b.top && u.y+e.bottom<=b.bottom).toBe(true)
            for(const v of [...a.playerTeam.getChildren(),...a.enemyTeam.getChildren()])
                if(v!==u && v.active) expect(bodiesOverlap(u,e,placedBody(v))).toBe(false)
        }
        for(let n=1;n<=2;n++){
            const before=t.health, item=total("Echo Tempest"), dagger=total(u.abilityName)
            hits.mockClear()
            times.length=0
            moves.mockClear()
            charge()
            expect(casts).toHaveBeenCalledTimes(n)
            const start=casts.mock.results[n-1].value
            expect(u.mana).toBe(0)
            expect(u.ritual?.victim).toBe(t)
            expect(hits).toHaveBeenCalledTimes(echo?1:0)
            expect(total("Echo Tempest")-item).toBeCloseTo(before-t.health)
            if(echo) expect(before).toBeGreaterThan(t.health)
            if(n===1 && scenario==="blocked") block(t.x+64,t.y)
            if(n===1 && scenario==="surrounded")
                for(const x of [-64,0,64]) for(const y of [-64,0,64]) if(x||y) block(t.x+x,t.y+y)
            const hp=t.health
            frame(rites.hidden-1)
            expect(t.health).toBe(hp)
            expect(u.visible).toBe(false)
            const old=new Set(fx), count=labels.length
            t.facing="left"
            rolls.mockClear()
            frame(1)
            expect(t.health).toBeLessThan(hp)
            expect(u.ritual?.victim).toBe(t)
            expect(hits).toHaveBeenCalledTimes(echo?2:1)
            expect(times,`cast ${n} at ${start} ms`).toEqual(echo?[start,start+rites.hidden]:[start+rites.hidden])
            expect(rolls).toHaveBeenCalledWith(riteDamage(u))
            const roll=rolls.mock.results[0].value
            expect(hits.mock.calls.at(-1)).toEqual([roll.value,u,"holy",roll.crit,true,u.abilityName])
            expect(total(u.abilityName)-dagger).toBeCloseTo(hp-t.health)
            chart.flush()
            expect(chart.getState()).toEqual(chart.ledger.snapshot())
            expect(labels).toHaveLength(count+1)
            const label=labels[count]
            expect(label.visible && label.alpha>0 && label.scaleX>0).toBe(true)
            expect(Math.abs(label.x-t.x)).toBeLessThanOrEqual(2)
            expect(label.y).toBe(t.y-(scene.usesBoard?18:54))
            expect(label.layers).toHaveLength(2)
            for(const layer of label.layers) {
                expect(layer).toMatchObject({text:String(Math.round(hp-t.health)),visible:true,active:true})
                expect(layer.alpha*layer.scaleX*layer.scaleY).toBeGreaterThan(0)
            }
            const fresh=fx.filter(f=>!old.has(f))
            for(const [effects,y] of [
                [fresh.filter(f=>f instanceof HolyHit),t.y],
                [fresh.filter(f=>f.sprite==="fx-last-rites-cross"),t.y-14]
            ] as const){
                expect(effects).toHaveLength(1)
                expect(effects[0]).toMatchObject({active:true,visible:true,x:t.x,y})
                expect(effects[0].alpha*effects[0].scaleX*effects[0].scaleY).toBeGreaterThan(0)
            }
            expect(a.lastPlay(u)).toContain(`-casting-${u.facing}`)
            checkSafe()
            if(scenario==="surrounded") expect(u).toMatchObject({...origin,facing:"right"})
            else {
                expect(u.x).not.toBe(origin.x)
                if(scenario!=="blocked" && scenario!=="corner"){
                    expect(u.facing).toBe("left")
                    expect(u.x).toBeGreaterThan(t.x)
                    expect(u.y).toBe(t.y)
                }
            }
            const impact=position(u)
            const obstacle=scenario==="return"?block(origin.x,origin.y):undefined
            frame(rites.exposed)
            expect(a.now()-start).toBe(rites.hidden+rites.exposed)
            expect(fx.filter(f=>!old.has(f) && f.sprite==="fx-last-rites-shatter")).toMatchObject([{x:t.x,y:t.y-14}])
            checkSafe()
            if(obstacle) {
                expect(position(u)).not.toEqual(impact)
                const nearestGap=bodyExtentsOf(obstacle).right+bodyExtentsOf(u).left
                expect(Math.hypot(u.x-origin.x,u.y-origin.y)).toBeCloseTo(nearestGap)
                obstacle.setActive(false)
                u.teleportTo(origin.x,origin.y)
            } else expect(u).toMatchObject(origin)
            if(scenario==="surrounded") expect(moves).not.toHaveBeenCalled()
            expect(u).toMatchObject({visible:true,casting:false,canBeTargeted:true,moveLocked:false,manaLocked:false})
            expect(u.priorityTarget).toBe(t)
            expect(hits).toHaveBeenCalledTimes(echo?2:1)
            for(const effect of fx) if(effect.active) effect.destroy()
        }
    })
}
