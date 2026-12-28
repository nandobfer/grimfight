import {afterEach,it,expect,vi} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
afterEach(()=>{AudioDirector.current?.dispose();vi.unstubAllGlobals()})
it("consolida operação, ignora reconstrução e cancela mudança durante hidratação",async()=>{
    const {director:d,events}=fixture(),metrics=vi.fn()
    events.on("audio-metric",metrics)
    const t=d.traits,play=vi.spyOn(d,"play")
    const row=(activeStage:number,name="Arcanist")=>({name,activeStage})
    t.baseline([])
    await settle()
    for(const stage of [2,2,4,2,0]){
        t.prepare([row(5,"Holy")])
        t.prepare([row(stage)])
        await settle()
    }
    t.prepare([row(1)])
    t.prepare([])
    await settle()
    t.prepare([row(1)])
    t.baseline([row(2)])
    await settle()
    t.commit([row(1,"Druid")])
    expect(play.mock.calls.map(([key])=>key)).toEqual(["synergyOn","synergyUp","synergyDown","synergyOff","synergySwap"])
    expect(metrics.mock.calls.filter(([k])=>k==="synergy_played")).toHaveLength(5)
    expect(metrics).toHaveBeenCalledWith("synergy_grouped",1)
    expect(metrics).toHaveBeenCalledWith("synergy_recompute",1)
    expect(metrics).not.toHaveBeenCalledWith("synergy_duplicate",1)
})
it("sem contexto mantém a referência e não anuncia o passado",()=>{
    const {director:d,events,context}=fixture(),metrics=vi.fn()
    events.on("audio-metric",metrics)
    context.state="suspended"
    const team=[{name:"Druid",activeStage:1}]
    d.traits.commit([])
    d.traits.commit(team)
    context.state="running"
    d.traits.commit(team)
    expect(metrics).toHaveBeenCalledWith("synergy_dropped",1)
    expect(metrics).not.toHaveBeenCalledWith("synergy_played",1)
})
