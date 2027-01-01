import {it,expect} from "vitest"
import "../support/godric"
import {TraitsRegistry} from "../../src/game/systems/Traits/TraitsRegistry"

it("recomputes Holy in both directions even when the same instance is retained",()=>{
    const holy=TraitsRegistry.create("Holy")
    expect(holy.comp).toEqual(["uriel","lalatina","melo","godric","cassio","abel"])
    expect(holy.maxStage).toBe(6)
    for(const n of [0,1,2,3,4,5,6,5,4,3,2,1,0]){
        holy.activeComp=new Set(Array.from({length:n},(_,i)=>String(i)))
        holy.getActiveStage()
        expect(holy.activeStage).toBe(n-n%2)
    }
    expect([...holy.stages.values()].map(s=>[s.manaPerSecond,s.healingFactor])).toEqual([[3,.1],[5,.15],[7,.2]])
    expect(TraitsRegistry.entries().filter(t=>t.entry.comp.includes("godric")).map(t=>t.name).sort()).toEqual(["Attacker","Holy"])
})
