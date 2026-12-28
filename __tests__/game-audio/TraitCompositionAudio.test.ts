import {afterEach,it,expect,vi} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {TraitAudioMetrics,synergyMetrics} from "../../src/game/systems/Audio/TraitAudioMetrics"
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
it("duas solicitações ao mixer pela mesma confirmação contam uma mudança e uma duplicação",async()=>{
    const {director:d,events}=fixture(),metrics=new TraitAudioMetrics()
    events.on("audio-metric",(key,count)=>{if(synergyMetrics.includes(key))metrics.add(key,count)})
    const play=vi.spyOn(d,"play"),start=vi.spyOn(d.mixer!,"start")
    const team=[{name:"Druid",activeStage:1}]
    d.traits.baseline([])
    await settle()
    d.traits.commit(team)
    const options=play.mock.calls[0][4]!
    d.play("synergyOn",undefined,undefined,false,{confirmation:options.confirmation})
    expect(start.mock.calls.map(([v])=>v.key)).toEqual(["synergyOn","synergyOn"])
    expect(metrics.summary()).toMatchObject({audio_synergy_eligible:1,audio_synergy_played:1,audio_synergy_duplicate:1})
    d.traits.commit([])
    d.traits.commit(team)
    expect(metrics.summary()).toMatchObject({audio_synergy_eligible:3,audio_synergy_played:3,audio_synergy_duplicate:1})
})
it("rejeição seguida de dois inícios corrige o descarte e conta uma duplicação",async()=>{
    const {director:d,events}=fixture(),metrics=new TraitAudioMetrics()
    events.on("audio-metric",(key,count,confirmation)=>{if(synergyMetrics.includes(key))metrics.add(key,count,confirmation)})
    const play=vi.spyOn(d,"play"),start=vi.spyOn(d.mixer!,"start").mockReturnValueOnce(false)
    d.traits.baseline([])
    await settle()
    d.traits.commit([{name:"Druid",activeStage:1}])
    expect(metrics.summary()).toMatchObject({audio_synergy_eligible:1,audio_synergy_dropped:1,audio_synergy_played:0})
    const confirmation=play.mock.calls[0][4]!.confirmation
    const retry=()=>d.play("synergyOn",undefined,undefined,false,{confirmation})
    retry()
    expect(metrics.summary()).toMatchObject({audio_synergy_eligible:1,audio_synergy_dropped:0,audio_synergy_played:1,audio_synergy_duplicate:0})
    retry()
    expect(start.mock.results.map(r=>!!r.value)).toEqual([false,true,true])
    expect(metrics.summary()).toMatchObject({audio_synergy_eligible:1,audio_synergy_dropped:0,audio_synergy_played:1,audio_synergy_duplicate:1})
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
    expect(metrics).toHaveBeenCalledWith("synergy_dropped",1,expect.any(Object))
    expect(metrics.mock.calls.some(([key])=>key==="synergy_played")).toBe(false)
})
