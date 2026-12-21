import { expect, it, vi } from 'vitest'
import type { Creature } from '../../src/game/creature/Creature'
import { AdventureEncounter } from '../../src/game/systems/Adventure/AdventureEncounter'
import { DungeonLayout } from '../../src/game/systems/Adventure/Dungeon/DungeonGenerator'
import { DungeonNavigation } from '../../src/game/systems/Adventure/Dungeon/DungeonNavigation'
import { DungeonGeometry } from '../../src/game/systems/Adventure/Dungeon/DungeonGeometry'
import { dungeons } from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'
import { AdventureBoss, drawStrike, hit } from '../../src/game/systems/Adventure/Expedition/AdventureBoss'
import { crosses } from '../../src/game/systems/Adventure/Expedition/AdventureStrike'
import { AdventureCompanionEvasion } from '../../src/game/systems/Adventure/Party/AdventureCompanionEvasion'
import { patterns } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'
import { bossBalance } from '../../src/game/systems/Adventure/Expedition/AdventureBalance'

it.each(['cone','circles','strip'] as const)('recorta aviso, trajeto e impacto de %s na sombra da coluna',shape=>{
    const pattern=patterns['frozen-cathedral']
    const index=pattern.findIndex(a=>a.shape===shape && (a.shape!=='strip'||a.wide))
    const map=new DungeonLayout(16,16,1)
    map.carve(1,1,14,14)
    map.cells[11*16+11]=0
    const geo=new DungeonGeometry(map), nav=new DungeonNavigation(geo)
    const center=shape==='strip'?{x:544,y:544}:{x:640,y:736}
    const unit={...center,name:'glacial_guardian',scene:{floor:1},health:100,maxHealth:100,active:true,
        getAnimation:()=>undefined,animator:{keyFor:()=>''},calculateDamage:()=>({value:5}),stopMoving:vi.fn(),idle:vi.fn()}
    const boss=new AdventureBoss(unit as unknown as Creature,new AdventureEncounter('king','host'),geo,patterns['frozen-cathedral'],nav)
    boss.center=center
    boss.resume({index,enraged:false,cooldown:0,strike:undefined})
    const actor=(dy:number)=>({x:center.x+(shape==='strip'?180:140),y:center.y+dy,active:true,health:100,speed:150,width:32,height:32,originX:.5,originY:.5,canBeTargeted:true,takeDamage:vi.fn()})
    const front=shape==='strip'?actor(96):{...actor(-62),x:750}, behind=actor(shape==='strip'?244:-30), targets=[front,behind] as unknown as Creature[]
    boss.tick(1500,targets)
    const s=boss.strike!
    expect(hit(s,front)).toBe(true)
    expect(hit(s,behind)).toBe(false)
    expect(hit({...s,regions:undefined},behind) || !!s.lanes).toBe(true)
    expect(crosses(s,behind,actor(shape==='strip'?240:-28))).toBe(false)
    const body={left:8,right:8,top:8,bottom:8}
    expect(new AdventureCompanionEvasion(s).next(behind,200,nav,body,1)).toBeUndefined()
    expect(new AdventureCompanionEvasion(s).next(front,200,nav,body,1)).toBeDefined()
    const paths:number[][][]=[]
    const graphics={lineStyle(){return this},fillStyle(){return this},beginPath(){paths.push([]);return this},
        moveTo(x:number,y:number){paths.at(-1)!.push([x,y]);return this},lineTo(x:number,y:number){return this.moveTo(x,y)},
        closePath(){return this},fillPath(){return this},strokePath(){return this}}
    drawStrike(graphics as unknown as Parameters<typeof drawStrike>[0],s)
    const marked=({x,y}:typeof center)=>paths.some(poly=>poly.every(([a,b],i)=>{
        const [c,d]=poly[(i+1)%poly.length]
        return (x-a)*(d-b)<=(y-b)*(c-a)
    }))
    expect([marked(front),marked(behind)]).toEqual([true,false])
    boss.resume(JSON.parse(JSON.stringify(boss.snapshot())))
    boss.tick(s.remaining,targets)
    expect(front.takeDamage).toHaveBeenCalledOnce()
    expect(behind.takeDamage).not.toHaveBeenCalled()
})

for (const theme of ['frozen-cathedral','forgotten-forest'] as const) {
    const pattern = patterns[theme]
    for(const [index,attack] of pattern.entries())it.each([false,true])(`${attack.name}: aviso salvo, impacto único e interrupção, fúria %s`,rage=>{
        const map = new DungeonLayout(16,16,1)
        map.carve(1,1,14,14)
        const nav = new DungeonNavigation(new DungeonGeometry(map))
        const unit = {name:dungeons[theme].boss,scene:{floor:1},x:512,y:512,health:rage?25:100,maxHealth:100,active:true,
            abilityPower:110,attackDamage:120,getAnimation:()=>undefined,animator:{keyFor:()=>''},calculateDamage:(value:number)=>({value}),
            setTint:vi.fn(),stopMoving:vi.fn(),idle:vi.fn(),frozen:false}
        const target = {x:536,y:512,active:true,health:100,speed:150,width:32,height:32,originX:.5,originY:.5,canBeTargeted:true,takeDamage:vi.fn()}
        const control = vi.fn()
        const create = ()=>{
            const b=new AdventureBoss(unit as unknown as Creature,new AdventureEncounter('king','host'),[],pattern,nav,control)
            b.center={x:512,y:512}
            return b
        }
        const stuck = {...target, speed:0, frozen:true, takeDamage:vi.fn()}
        const targets=[target,stuck,target] as unknown as Creature[]
        const caster=create()
        caster.resume({index,enraged:false,cooldown:0,strike:undefined})
        caster.tick(1,targets)
        expect(caster.enraged).toBe(rage)
        expect(caster.strike?.radius).toBe(attack.radius)
        expect(caster.strike?.name).toBe(attack.name)
        caster.tick(attack.duration/2,targets)
        const saved=JSON.parse(JSON.stringify(caster.snapshot()))
        const restored=create()
        restored.resume(saved)
        expect(restored.strike).toEqual(caster.strike)
        const s=restored.strike!
        const impact = vi.fn()
        restored.onImpact = caster.onImpact = impact
        expect(hit(s,target)).toBe(true)
        restored.tick(s.remaining,targets)
        expect(impact).toHaveBeenCalledWith(s,restored.sequence)
        expect(target.takeDamage.mock.calls[0][0]).toBeCloseTo(unit[attack.attribute]*attack.factor*(rage?bossBalance.fury:1))
        expect(target.takeDamage).toHaveBeenCalledOnce()
        expect(stuck.takeDamage).toHaveBeenCalledOnce()
        expect(control).toHaveBeenCalledTimes(attack.shape==='circles' && attack.control ? 2 : 0)
        const after=create()
        after.resume(restored.snapshot())
        after.tick(1,targets)
        unit.frozen=true
        caster.tick(attack.duration,targets)
        expect(caster.strike).toBeUndefined()
        expect(impact).toHaveBeenCalledOnce()
        expect(target.takeDamage).toHaveBeenCalledOnce()
    })
}
