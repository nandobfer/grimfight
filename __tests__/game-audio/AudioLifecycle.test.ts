import { EventEmitter } from "node:events"
import { fixture, settle } from "../support/audioFixture"
import { it, expect, vi, afterEach } from "vitest"
import { AudioDirector, preparation, spatial } from "../../src/game/systems/Audio/AudioDirector"
import { BossStrikeAudio } from "../../src/game/systems/Audio/BossStrikeAudio"
import { DungeonAudio } from "../../src/game/systems/Audio/DungeonAudio"
import { AudioSettings, audioSettings, defaults } from "../../src/game/systems/Audio/AudioSettings"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"
import { sustain } from "../../src/game/systems/Audio/IceLightningAudio"
import { budget } from "../../src/game/systems/Audio/AudioMixer"
import { navigateSound, navigation } from "../../src/game/systems/Audio/NavigationAudio"
import { PreparationDragController } from "../../src/game/ui/Preparation/PreparationDragController"
vi.mock("../../src/game/ui/Preparation/PreparationCharacterSprite", () => ({PreparationCharacterSprite: class {}}))
vi.mock("../../src/game/tools/EventBus", () => ({EventBus: new EventEmitter()}))
import { AdventureCombatState } from "../../src/game/systems/Adventure/AdventureCombatState"
import { Lifetime } from "../../src/game/tools/Lifetime"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"

it("entrega a vítima à música antes do filtro de efeitos silenciados",()=>{
    const {director,actor}=fixture()
    const enemy={team:{}} as Creature
    const score=director.adventureMusic=new AdventureMusic("necropolis",actor,vi.fn())
    const action=vi.spyOn(score,"action")
    audioSettings.update({combat:0},false)
    director.play("arrowHit",actor,enemy,false,{victim:actor,occurrence:8})
    expect(action).toHaveBeenCalledWith(expect.any(Number),"arrowHit",enemy,actor,8)
})

it("S09: contato no herói local sobrevive a uma voz comum com orçamento ocupado",async()=>{
    const {director,actor}=fixture()
    const enemy=Object.assign(new EventEmitter(),{active:true,x:15,y:0}) as unknown as Creature
    director.play("aegisBlock",actor,enemy,false,{victim:actor})
    await settle()
    const mixer=director.mixer!
    const protectedVoice=[...mixer.voices].find(v=>v.key==="aegisBlock")
    expect(protectedVoice?.priority).toBe(1)
    for(const key of ["sprout","guardianGuard","smiteFire","smiteSpark","lifeBack","bearPulse","catLeap"] as const){
        director.play(key,actor,enemy)
        director.play(key,{x:300,y:0},enemy)
    }
    await settle()
    expect(mixer.voices.size).toBe(budget.combat)
    expect(mixer.voices.has(protectedVoice!)).toBe(true)
})

it("inicia fogo e pressão com o último ganho solicitado durante a decodificação",async()=>{
    const {director,actor}=fixture()
    const start=vi.spyOn(director.mixer!,"start")
    director.layer("embers","embers",{x:20,y:0},.8)
    const point={x:300,y:20}
    director.layer("embers","embers",point,.15)
    director.layer("tension","tension",undefined,.25)
    await settle()
    const pos=spatial(point,actor,400,true)
    expect(start.mock.calls.find(([voice])=>voice.key==="embers")?.slice(2,4))
        .toEqual([pos.pan,pos.volume*sounds.embers.gain*.15])
    expect(start.mock.calls.find(([voice])=>voice.key==="tension")?.[3]).toBeCloseTo(sounds.tension.gain*.25)
})
it.each(["integral","ator","salto"])("descarta passo ainda em decodificação após reset %s",async reset=>{
    const {director,actor,scene}=fixture()
    Object.assign(actor,{visible:true,health:100})
    const dungeon=new DungeonAudio(Object.assign(scene,{appearance:{theme:"dark-dungeon"}}) as unknown as Game,director)
    const start=vi.spyOn(director.mixer!,"start")
    dungeon.walk(actor,0,0)
    dungeon.walk(actor,30,0)
    dungeon.tick(false,actor)
    expect(director.mixer!.cache.status(sounds.stoneStep.files[0])).toBe("carregando")
    if(reset==="integral") dungeon.resetSteps()
    dungeon.walk(actor,reset==="salto"?180:32,0,reset==="ator")
    await settle()
    expect(director.mixer!.cache.ready(sounds.stoneStep.files[0])).toBeDefined()
    expect(start.mock.calls.some(([v])=>v.key==="stoneStep")).toBe(false)
})
it("aquece A/B/C ao sair do mudo e inicia os três avisos sem aguardar rede",async()=>{
    const {director,fetch}=fixture()
    audioSettings.update({...defaults,muted:true},false)
    director.warmWarnings(["royal-strike"])
    audioSettings.update(defaults,false)
    await settle()
    const now=vi.spyOn(performance,"now")
    fetch.mockClear()
    try {
        const key="royal-strike-warning"
        for(const [index,file] of sounds[key].files.entries()){
            now.mockReturnValue(index*1000)
            const started=vi.fn()
            const voice=director.play(key,undefined,undefined,false,{started})
            now.mockReturnValue(index*1000+150)
            expect(voice?.file).toBe(file)
            expect(started).toHaveBeenCalledOnce()
            voice?.stop()
        }
        expect(fetch).not.toHaveBeenCalled()
    } finally {now.mockRestore()}
})
it("conta o anúncio bloqueado uma vez, exclui silêncio voluntário e mede só a voz iniciada",async()=>{
    const {director,context,scene,actor}=fixture()
    Object.assign(actor,{visible:true,health:100,scene:Object.assign(scene,{audioDirector:director})})
    director.warmWarnings(["royal-strike"])
    await settle()
    const metrics=vi.spyOn(director,"dungeonMetric")
    const sound=new BossStrikeAudio()
    const s={kind:0,origin:actor,points:[actor],angle:0,radius:30,length:0,duration:900,remaining:900}
    context.state="suspended"
    sound.update(actor,"royal-strike",s,1)
    sound.update(actor,"royal-strike",s,1)
    context.state="running"
    audioSettings.update({...defaults,muted:true},false)
    sound.update(actor,"royal-strike",s,2)
    audioSettings.update(defaults,false)
    sound.update(actor,"royal-strike",s,3)
    expect(metrics.mock.calls.flat()).toEqual(["dungeon_announced","dungeon_announced","dungeon_timely"])
})
it("move a fonte em loop, retoma uma vez e cancela a decodificação pendente",async()=>{
    const {director,sources,events}=fixture()
    const started=vi.fn()
    director.layer("embers","embers",{x:20,y:0},1,started)
    director.stopPersistent("embers")
    await settle()
    expect(sources).toHaveLength(0)
    director.layer("embers","embers",{x:20,y:0},1,started)
    await settle()
    const v=[...director.mixer!.voices][0]
    const move=vi.spyOn(v,"move")
    director.layer("embers","embers",{x:80,y:0},.2,started)
    expect(move).toHaveBeenCalledOnce()
    expect(sources[0]).toMatchObject({loop:true,loopStart:.1,loopEnd:sounds.embers.duration-.1})
    events.emit("pause")
    expect(sources[0].stop).toHaveBeenCalledOnce()
    events.emit("resume")
    for(let i=0;i<2;i++) director.layer("embers","embers",{x:80,y:0},1,started)
    await settle()
    expect(started).toHaveBeenCalledTimes(2)
    director.debug=true
    expect(director.mixer!.voices.size).toBe(0)
})
afterEach(() => {
    navigation.metric = undefined
    AudioDirector.current?.dispose()
    audioSettings.update(defaults, false)
    vi.unstubAllGlobals()
})

it("reconstrói somente a tempestade vigente após pausa e escuta isolada",async()=>{
    const {director,actor,events,scene,sources}=fixture()
    Object.assign(actor,{scene})
    const end=sustain(actor,"blizzardWind")
    Object.assign(scene,{audioDirector:director})
    director.ice.sync()
    const cancel=sustain(actor,"blizzardWind")
    await settle()
    const voices=()=>[...director.mixer!.voices].map(v=>v.key)
    expect(voices()).toEqual(["blizzardWind","blizzardWind"])
    events.emit("pause")
    cancel()
    scene.combatClock.speed=5
    events.emit("resume")
    await settle()
    expect(voices()).toEqual(["blizzardWind"])
    director.debug=true
    await director.example(["lightning","sparkJump"],true)
    expect(voices()).toEqual(["lightning"])
    const stale=sources.at(-1)?.onended
    director.stopPreview()
    stale?.()
    director.debug=false
    await settle()
    expect(voices()).toEqual(["blizzardWind"])
    end()
    expect(voices()).toEqual([])
})

it("publica a corrente com vítima mesmo com o anfitrião silenciado",()=>{
    const {director,actor,events}=fixture()
    const send=vi.fn()
    events.on("adventure-action",send)
    audioSettings.update({muted:true},false)
    director.emit("lightning",actor,actor,false,actor,18,0)
    expect(send).toHaveBeenCalledWith(actor,"lightning",{x:actor.x,y:actor.y},false,actor,18,0)
    expect(director.mixer?.voices.size).toBe(0)
})

it("conta uma assinatura por corrente e distingue repetição bloqueada",async()=>{
    const {director,actor,events}=fixture()
    const metrics:string[]=[]
    events.on("audio-metric",k=>metrics.push(k))
    for(let i=0;i<2;i++){
        director.emit("lightning",actor,actor,false,actor,15,0)
        director.emit("sparkJump",actor,actor,false,actor,15,1)
        director.emit("shatter",actor,actor,false,actor,16,0)
    }
    await settle()
    expect(metrics.filter(k=>k.startsWith("skill_")).sort()).toEqual(["skill_break_blocked","skill_jump_blocked","skill_played"])
    expect(director.mixer?.voices.size).toBe(3)
})

it.each([true,false])("preserva uma morte na derrota da réplica, buffer pronto=%s",async ready=>{
    const {director,scene,actor,sources,events}=fixture()
    scene.isAdventureReplica=true
    if(ready) await settle()
    director.play("death",actor,actor,false,{victim:actor})
    expect(sources).toHaveLength(ready?1:0)
    director.resetRemoteAudio(true)
    director.result("defeat","death")
    events.emit("gamestate","idle")
    await settle()
    expect(sources).toHaveLength(1)
    expect(sources[0].stop).not.toHaveBeenCalled()
    sources[0].onended?.()
    expect(director.mixer!.voices.size).toBe(0)
})

it.each(["death","crumble"] as const)("morte de invocação (%s) não substitui a voz do herói do grupo",async key=>{
    const {director,scene,actor}=fixture()
    scene.isAdventureReplica=true
    await settle()
    director.play("death",actor,actor,false,{victim:actor})
    const heroVoice=[...director.mixer!.voices][0]
    director.play(key,actor,actor,false,{victim:actor,summonId:"summon:1"})
    await settle()
    expect(director.mixer!.voices.size).toBe(2)
    director.resetRemoteAudio(true)
    expect([...director.mixer!.voices]).toHaveLength(1)
    expect(director.mixer!.voices.has(heroVoice)).toBe(true)
    expect(heroVoice.result).toBe(true)
})

it.each([true,false])("remoção da invocação interrompe seu passo, iniciado=%s",async started=>{
    const {director,scene,actor,sources}=fixture()
    scene.isAdventureReplica=true
    actor.visible=true
    const sprite=Object.assign(new EventEmitter(),{active:true,visible:true})
    director.play("stepBone",actor,actor,false,{summon:sprite as unknown as Phaser.GameObjects.Sprite})
    if(started) await settle()
    sprite.emit("destroy")
    await settle()
    expect(sources).toHaveLength(started?1:0)
    if(started) expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(actor.active && actor.visible).toBe(true)
    expect(sprite.listenerCount("destroy")).toBe(0)
})

it.each(["snowWarning","soulLink","pumpkinFuse"] as const)("agrupa %s até a última interrupção",async key=>{
    const {director,actor,sources}=fixture()
    const units=[actor,...[6,7].map(x=>Object.assign(new EventEmitter(),{x,y:3,active:true}) as unknown as Creature)]
    units.forEach((u,i)=>director.emit(key,u,u,false,undefined,i+1))
    director.cancelCue(1)
    actor.active=false
    await settle()
    expect(sources).toHaveLength(1)
    expect(director.grouped).toBe(2)
    director.cancelCue(2)
    expect(sources[0].stop).not.toHaveBeenCalled()
    director.cancelCue(3)
    expect(sources[0].stop).toHaveBeenCalledOnce()
    for(const u of units) expect(u.listenerCount("destroy")).toBe(0)
})

it.each([true,false])("posiciona o aviso pela Nevasca restante com vítima visível=%s",async visible=>{
    const {director,scene,actor,sources}=fixture()
    scene.isAdventureReplica=true
    const start=vi.spyOn(director.mixer!,"start")
    const first={x:1,y:3}, second={x:80,y:3}
    const other=Object.assign(new EventEmitter(),{x:50,y:3,active:true}) as unknown as Creature
    const victim=Object.assign(new EventEmitter(),{x:2,y:3,active:true}) as unknown as Creature
    const secondVictim=Object.assign(new EventEmitter(),{x:70,y:3,active:true}) as unknown as Creature
    director.play("snowWarning",first,actor,false,{occurrence:1,victim})
    director.play("snowWarning",second,other,false,{occurrence:2,victim:secondVictim})
    expect(director.grouped).toBe(1)
    director.cancelCue(1)
    first.x=victim.x=-1
    if(!visible) secondVictim.x=-1
    await settle()
    if(!visible) {
        expect(sources).toHaveLength(0)
        return
    }
    expect(sources).toHaveLength(1)
    const expected=spatial(second,actor,scene.cameras.main.worldView.width/2,true)
    expect(start.mock.calls[0][2]).toBeCloseTo(expected.pan)
    expect(start.mock.calls[0][3]).toBeCloseTo(expected.volume*sounds.snowWarning.gain,6)
})

it("conta o encontro e os descartes sem assinatura durante suspensão",()=>{
    const {director,context,events,actor}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    context.state="suspended"
    director.emit("stepBone",actor,actor)
    director.emit("boneSlam",actor,actor)
    events.emit("gamestate","idle")
    const total=(key:string)=>metrics.mock.calls.filter(([k])=>k===key).reduce((n,[,v])=>n+v,0)
    expect(total("best_eligible")).toBe(1)
    expect(total("best_signed")).toBe(0)
    expect(total("best_requests")).toBe(2)
    expect(total("best_dropped")).toBe(2)
})

it("conta expulsão por orçamento sem incluir fim natural ou parada voluntária",async()=>{
    const {director,events,sources,actor}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    for(let i=0;i<=sounds.stepPlate.limit;i++) director.emit("stepPlate",{x:i*budget.radius,y:3},actor)
    await settle()
    expect(sources).toHaveLength(sounds.stepPlate.limit+1)
    expect(sources.filter(s=>s.stop.mock.calls.length)).toHaveLength(1)
    sources.find(s=>s.onended)?.onended?.()
    director.mixer!.stop()
    expect(metrics.mock.calls.filter(([k])=>k==="best_dropped")).toEqual([["best_dropped",1]])
})

it("falha em lote não confirma a assinatura e uma voz removida não volta após decodificação",async()=>{
    const {director,actor,events,sources}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    director.emit("stepPlate",actor,actor)
    director.emit("stepPlate",actor,actor)
    actor.emit("destroy")
    await settle()
    expect(sources).toHaveLength(0)
    expect(metrics).toHaveBeenCalledWith("best_dropped",2)
    expect(metrics.mock.calls.some(([k])=>k==="best_signed"||k==="best_grouped")).toBe(false)
    events.emit("gamestate","idle")
    expect(metrics).toHaveBeenCalledWith("best_eligible",1)
})

it("cancela uma preparação em decodificação e encerra só a ocorrência indicada",async()=>{
    const {director,actor,events,sources}=fixture()
    const metrics:string[]=[]
    events.on("audio-metric",k=>metrics.push(k))
    director.emit("snowWarning",actor,actor,false,undefined,1)
    director.cancelCue(1)
    await settle()
    expect(sources).toHaveLength(0)
    director.emit("snowWarning",actor,actor,false,undefined,2)
    director.emit("snowWarning",actor,actor,false,undefined,2)
    director.emit("soulLink",actor,actor,false,undefined,4)
    await settle()
    expect(sources).toHaveLength(2)
    expect(metrics.filter(k=>k==="best_signed")).toHaveLength(1)
    expect(metrics.filter(k=>k==="best_grouped")).toHaveLength(1)
    director.cancelCue(2)
    expect(sources.filter(s=>s.stop.mock.calls.length)).toHaveLength(1)
    actor.emit("destroy")
    expect(sources.every(s=>s.stop.mock.calls.length===1)).toBe(true)
    expect(actor.listenerCount("died")).toBe(0)
})

it("silenciar só música mantém combate e o canal de avisos ativos", async () => {
    const {director, actor, sources} = fixture()
    audioSettings.update({music:0},false)
    await settle()
    director.play("heal",actor,actor)
    expect(sources.length).toBe(1)
    expect(director.mixer?.musicInput.gain.value).toBe(0)
})

it("reserva a ameaça ao herói mesmo com o canal de combate saturado",async()=>{
    const {director,actor,scene}=fixture()
    Object.assign(actor,{visible:true,health:100})
    const boss=Object.assign({active:true,visible:true,health:100,x:10,y:0},{scene:Object.assign(scene,{audioDirector:director})}) as unknown as Creature
    const point={x:5,y:3}
    const s={kind:0,origin:point,points:[point],angle:0,radius:30,length:0,duration:900,remaining:900}
    const fill=()=>{for(const key of ["gold","chest","death","heal","slash","arrow","steel","arrowHit","fireball","lightning","freeze","shatter"] as const)
        director.play(key,point,actor,false,{victim:actor})}
    fill()
    await settle()
    expect(director.mixer!.voices.size).toBe(budget.combat)
    new BossStrikeAudio().update(boss,"royal-strike",s,1)
    await settle()
    fill()
    await settle()
    expect([...director.mixer!.voices].find(v=>v.key==="royal-strike-warning")?.priority).toBe(1)
})

it("na pausa somente a navegação responde e a escuta individual a silencia", async () => {
    const {director, sources, events,scene} = fixture()
    const metric = navigation.metric = vi.fn()
    scene.combatClock.speed = 5
    events.emit("pause")
    director.play("gold")
    director.play("chest")
    navigateSound("uiOpen")
    navigateSound("uiOpen")
    await settle()
    expect(sources).toHaveLength(1)
    expect(sources[0].start).toHaveBeenCalledOnce()
    expect(metric).toHaveBeenCalledWith("duplicates")
    expect(metric).toHaveBeenCalledWith("responded")
    scene.game.events.emit("pause")
    expect(sources[0].stop).not.toHaveBeenCalled()
    director.debug = true
    navigateSound("uiConfirm")
    await settle()
    expect(sources).toHaveLength(1)
})

it("mede vozes independentes do mesmo gesto no mixer e separa a repetição bloqueada", async () => {
    const {director, events, sources, scene} = fixture()
    const metrics: string[] = []
    events.on("audio-metric", key => { if (key.startsWith("trade_")) metrics.push(key) })
    const trade = director.commerce
    const canvas = Object.assign(new EventTarget(), {
        setPointerCapture: vi.fn(), hasPointerCapture: () => false,
        getBoundingClientRect: () => ({left:0,top:0,width:100,height:100}),
    })
    Object.assign(scene.game, {canvas})
    Object.assign(scene, {audioDirector:director, canPrepare:()=>true, scale:{width:100,height:100}})
    Object.assign(document, {elementFromPoint:()=>canvas})
    const tap = vi.fn().mockImplementationOnce(() => {
        trade.report("buy")
        trade.settle("buy") // repeated handler, blocked before playback
        director.play("buy") // independent emission bypassing the handler
    }).mockImplementationOnce(() => {
        trade.record("cancelled")
        trade.settle("move", undefined, "sword")
    })
    const hud = {purchase:{active:false},hit:()=>({source:"store",tap})}
    const input = new PreparationDragController(scene as never, hud as never)
    try {
        for (const pointerId of [1,2]) {
            const coords = {pointerId,button:0,clientX:1,clientY:1}
            canvas.dispatchEvent(Object.assign(new Event("pointerdown"),coords))
            window.dispatchEvent(Object.assign(new Event("pointerup"),coords))
        }
    } finally { input.dispose() }
    expect(tap).toHaveBeenCalledTimes(2)
    expect(metrics).not.toContain("trade_confirmed")
    await settle()
    expect(sources.filter(s => s.start.mock.calls.length)).toHaveLength(3)
    expect(metrics.sort()).toEqual(["trade_gestures","trade_accepted","trade_confirmed","trade_duplicates",
        "trade_blocked","trade_gestures","trade_cancelled","trade_false_success"].sort())
})

it("conta a mudança na decisão e só confirma o contato na chegada", async () => {
    const {director,events,sources} = fixture()
    const metrics: string[] = []
    events.on("audio-metric", key => { if (key.startsWith("trade_")) metrics.push(key) })
    const contact = director.commerce.report("move", undefined, "bow", {}, true)
    expect(metrics).toEqual(["trade_gestures","trade_accepted"])
    expect(sources).toHaveLength(0)
    if (typeof contact !== "function") throw Error("missing contact")
    contact(true)
    contact(true)
    await settle()
    expect(metrics.at(-1)).toBe("trade_confirmed")
    const interrupted = director.commerce.report("move", undefined, "bow", {}, true)
    if (typeof interrupted !== "function") throw Error("missing contact")
    interrupted(false)
    interrupted(true)
    await settle()
    expect(metrics.at(-1)).toBe("trade_dropped")
    expect(sources).toHaveLength(1)
})

it.each([true,false])("reativa o atendimento durante decodificação de 120 ms, visita aberta: %s", async open => {
    vi.useFakeTimers({toFake:["setTimeout","performance"]})
    try {
        audioSettings.update({muted:true}, false)
        const {director, context, sources,fetch} = fixture()
        context.decodeAudioData.mockImplementation(() => new Promise(resolve =>
            setTimeout(() => resolve({length:100,numberOfChannels:2}),120)))
        expect(fetch).not.toHaveBeenCalled()
        audioSettings.update({muted:false}, false)
        expect((fetch.mock.calls as unknown[][]).filter(([url]) => sounds.merchant.files.some(file => String(url).includes(file))))
            .toHaveLength(sounds.merchant.files.length)
        let visiting = true
        director.play("merchant", undefined, undefined, false, {merchantOpen:()=>visiting})
        await settle()
        await vi.advanceTimersByTimeAsync(119)
        expect(sources).toHaveLength(0)
        visiting = open
        expect(sounds.merchant.files.map(file => director.mixer!.cache.ready(file))).toEqual([undefined,undefined,undefined])
        await vi.advanceTimersByTimeAsync(1)
        expect(sounds.merchant.files.every(file => director.mixer!.cache.ready(file))).toBe(true)
        expect(sources).toHaveLength(open ? 1 : 0)
        if (open) expect(sources[0].start).toHaveBeenCalledOnce()
    } finally { vi.useRealTimers() }
})

it("descarta o atendimento após três segundos com a loja aberta e usa o cache na visita seguinte", async () => {
    vi.useFakeTimers({toFake:["setTimeout","performance"]})
    try {
        audioSettings.update({muted:true}, false)
        const {director, context, sources, fetch} = fixture()
        context.decodeAudioData.mockImplementation(() => new Promise(resolve =>
            setTimeout(() => resolve({length:100,numberOfChannels:2}),3000)))
        audioSettings.update({muted:false}, false)
        const visit = {merchantOpen: () => true}
        director.play("merchant", undefined, undefined, false, visit)
        await settle()
        await vi.advanceTimersByTimeAsync(3000)
        expect(sounds.merchant.files.every(file => director.mixer!.cache.ready(file))).toBe(true)
        expect(sources).toHaveLength(0)
        fetch.mockClear()
        director.play("merchant", undefined, undefined, false, {merchantOpen: () => true})
        expect(sources).toHaveLength(1)
        expect(sources[0].start).toHaveBeenCalledOnce()
        expect(fetch).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
})

it("confirma compras próximas só no início real; separa silêncio, falha, recuperação e visibilidade", async () => {
    const {director, events, sources, context} = fixture()
    const metrics: string[] = []
    events.on("audio-metric", k => { if (k.startsWith("trade_")) metrics.push(k) })
    const trade = director.commerce
    trade.report("buy")
    trade.report("buy")
    expect(metrics).not.toContain("trade_confirmed")
    await settle()
    expect(sources).toHaveLength(2)
    expect(metrics.filter(k=>k==="trade_confirmed")).toHaveLength(2)
    audioSettings.update({interface:0}, false)
    trade.report("sell")
    expect(metrics.at(-1)).toBe("trade_muted")
    audioSettings.update(defaults, false)
    trade.report("drop",{x:-1,y:0},"bow")
    expect(metrics.at(-1)).toBe("trade_dropped")
    context.decodeAudioData.mockRejectedValueOnce(Error())
    trade.report("equip")
    await settle()
    expect(metrics.at(-1)).toBe("trade_dropped")
    trade.report("equip")
    await settle()
    expect(metrics.at(-1)).toBe("trade_confirmed")
    trade.report("remove")
    director.dispose()
    await settle()
    expect(sources).toHaveLength(3)
})

it("valida preferências por campo e mantém as mudanças sem acesso ao disco", () => {
    const prefs = new AudioSettings()
    vi.stubGlobal("localStorage", {
        getItem: () => JSON.stringify({ master: 12, combat: -5, muted: "false" }),
        setItem: () => {
            throw Error()
        },
    })
    expect(prefs.read()).toEqual({ ...defaults, master: 12 })
    prefs.update({ muted: true })
    expect(prefs.read().muted).toBe(true)
    prefs.update(defaults)
    expect(prefs.read()).toEqual(defaults)
})

it("mantém o impacto instantâneo e cancela uma preparação junto do modificador", async () => {
    const { director, actor, scene, sources } = fixture()
    const scope = new Lifetime()
    director.emit("explosion", actor, actor)
    await settle()
    expect(sources[0].start).toHaveBeenCalledWith(0, 0.332, undefined)
    director.prepare(actor, 500, scope)
    scene.combatClock.nowMs = 380
    scene.events.emit("preupdate")
    await settle()
    const t = preparation(120, 1)
    expect(t.offset + t.duration).toBeCloseTo(sounds.explosion.impact)
    expect(sources[1].start).toHaveBeenCalledWith(0, t.offset, t.duration)
    scope.dispose()
    expect(sources[1].stop).toHaveBeenCalledOnce()
    expect(scene.events.listenerCount("preupdate")).toBe(0)
})

it("mantém eventos confirmados do anfitrião mesmo silenciado e exclui previsão e origens ocultas", async () => {
    const { director, scene, events, actor, sources } = fixture()
    const send = vi.fn()
    events.on("adventure-action", send)
    audioSettings.update({ muted: true }, false)
    director.emit("arrow", actor, actor, true)
    director.emit("arrowHit", { x: -10, y: 0 }, actor)
    audioSettings.update(defaults, false)
    scene.isAdventureReplica = true
    director.emit("arrow", actor, actor)
    await settle()
    expect(sources).toHaveLength(0)
    expect(send).toHaveBeenCalledExactlyOnceWith(actor, "arrow", { x: 5, y: 3 }, true, undefined)
    expect(spatial({ x: 905, y: 3 }, actor, 400, true)).toMatchObject({ pan: 1 })
    expect(spatial({ x: 905, y: 3 }, actor, 400, true).volume).toBeLessThan(spatial(actor, actor, 400, true).volume)
})

it("agrupa contatos e descarta sons bloqueados, pausados e pendentes ao encerrar", async () => {
    const { director, scene, context, events, actor, sources } = fixture()
    context.state = "suspended"
    director.play("slash", actor)
    context.state = "running"
    director.play("block", actor)
    director.play("block", actor)
    await settle()
    expect(sources).toHaveLength(1)
    expect(director.grouped).toBe(1)
    events.emit("pause")
    scene.game.events.emit("pause")
    events.emit("resume")
    director.play("gold")
    await settle()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(sources).toHaveLength(1)
    scene.game.events.emit("resume")
    director.play("arrow", actor)
    events.emit("shutdown")
    await settle()
    expect(sources).toHaveLength(1)
    expect(events.eventNames()).toHaveLength(0)
    expect(scene.game.events.eventNames()).toHaveLength(0)
    expect(AudioDirector.current).toBeUndefined()
})

it("compara variantes, respeita parada e protege vozes de alta prioridade", async () => {
    const { director, sources, actor } = fixture()
    director.preview("arrow", -1, true)
    await settle()
    for (const file of sounds.arrow.files) {
        expect([...director.mixer!.voices][0].file).toBe(file)
        sources.at(-1)!.onended!()
        await settle()
    }
    director.stopPreview()
    expect(director.mixer!.voices.size).toBe(0)
    for (let i = 0; i < sounds.death.limit; i++) director.play("death", { x: i * 150, y: 0 }, actor)
    await settle()
    director.play("death", { x: 900, y: 0 })
    await settle()
    expect(director.mixer!.voices.size).toBe(sounds.death.limit)
    expect([...director.mixer!.voices].every((v) => v.priority === 1)).toBe(true)
})

it.each(["na entrada", "durante o carregamento"])("preserva a primeira reprodução para a Interface com Combate zerado %s", async (quando) => {
    if (quando === "na entrada") audioSettings.update({ combat: 0 }, false)
    const { director, actor, events, sources } = fixture()
    const metrics: string[] = []
    events.on("audio-metric", (key: string) => metrics.push(key))
    const scope = new Lifetime()
    director.prepare(actor, sounds.explosion.impact * 1000, scope)
    events.emit("preupdate")
    if (quando === "durante o carregamento") audioSettings.update({ combat: 0 }, false)
    await settle()
    expect(metrics).toEqual([])
    expect(sources).toHaveLength(0)
    director.play("gold")
    await settle()
    expect(metrics).toEqual(["requests", "played"])
    expect([...director.mixer!.voices].map(v => v.channel)).toEqual(["interface"])
    scope.dispose()
})

it("contabiliza o pedido da preparação expulsa por outra explosão", async () => {
    const { director, actor, events, sources } = fixture()
    const metrics: string[] = []
    events.on("audio-metric", (key: string) => metrics.push(key))
    const scope = new Lifetime()
    director.prepare(actor, sounds.explosion.impact * 1000, scope)
    events.emit("preupdate")
    await settle()
    expect(metrics.filter(k => k === "requests")).toHaveLength(1)
    for (let i = 0; i < sounds.explosion.limit; i++) {
        director.emit("explosion", actor, actor)
        await settle()
    }
    expect(sources[0].stop).toHaveBeenCalledOnce()
    scope.dispose()
    expect(metrics.filter(k => k === "requests")).toHaveLength(sounds.explosion.limit + 1)
    expect(metrics.filter(k => k === "dropped")).toHaveLength(1)
})

it("reserva a mesma variante para a preparação e o impacto da reconjuração",async()=>{
    const {director, actor, events, scene, sources}=fixture()
    director.emit("explosion",actor,actor)
    await settle()
    sources[0].onended!()
    const scope=new Lifetime()
    const commit=director.prepare(actor,500,scope)!
    scene.combatClock.nowMs=168
    events.emit("preupdate")
    await settle()
    const file=[...director.mixer!.voices][0].file
    expect(file).toBe(sounds.explosion.files[1])
    expect(sources[1].start).toHaveBeenCalledWith(0,0,sounds.explosion.impact)
    scene.combatClock.nowMs=500
    events.emit("preupdate")
    const castAbility=vi.fn(()=>director.emit("explosion",actor,actor))
    Object.assign(actor,{scene,health:1,castAbility})
    const combat=new AdventureCombatState(actor,vi.fn())
    combat.recasts.push({due:500,multiplier:1,prepared:commit})
    combat.resolveRecasts(scene.combatClock.nowMs)
    expect([...director.mixer!.voices].map(v=>v.file)).toEqual([file])
    expect(sources[2].start).toHaveBeenCalledWith(0,sounds.explosion.impact,undefined)
    combat.recasts.push({due:600,multiplier:1})
    combat.resolveRecasts(600)
    expect(castAbility).toHaveBeenCalledTimes(2)
    scope.dispose()
})

it("um resultado musical bloqueia o sinal de interface até a rodada seguinte",async()=>{
    const {director,events}=fixture()
    await settle()
    expect(director.claimResult("victory",()=>false)).toBe(false)
    expect(director.claimResult("victory",()=>true)).toBe(true)
    expect(director.result("victory","gold")).toBe(true)
    expect(director.result("victory","gold")).toBe(false)
    expect(director.mixer!.voices.size).toBe(0)
    events.emit("gamestate","fighting")
    director.result("victory","gold")
    expect(director.claimResult("victory",()=>true)).toBe(false)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["gold"])
    events.emit("shutdown")
})

it.each([
    ["victory",["gold","floorClear","reward"]],
    ["defeat",["gold"]],
] as const)("com a música dona do resultado (%s), mantém só os complementos de progressão",async(outcome,details)=>{
    const {director,events}=fixture()
    await settle()
    const play=vi.spyOn(director,"play")
    director.progression.credit()
    director.progression.grantLoot()
    director.claimResult(outcome,()=>true)
    vi.useFakeTimers()
    if(outcome==="victory") director.progression.victory()
    else director.progression.loss(false)
    vi.advanceTimersByTime(600)
    expect(play.mock.calls.map(([key])=>key)).toEqual(details)
    vi.useRealTimers()
    events.emit("shutdown")
})

it.each([[true,true],[false,true],[true,false],[false,false]])(
    "arbitra morte promovida pela Torre: iniciada=%s, música iniciou=%s",async(warm,started)=>{
        const {director,actor,events,sources}=fixture()
        if (warm) await settle()
        director.emit("death",actor,actor)
        if (warm) await settle()
        events.emit("gamestate","idle")
        expect(sources).toHaveLength(warm?1:0)
        expect(director.claimResult("defeat",()=>started)).toBe(started)
        await settle()
        expect(sources).toHaveLength(warm || !started ? 1 : 0)
        expect(director.mixer!.voices.size).toBe(started?0:1)
        if (warm) expect(sources[0].stop).toHaveBeenCalledTimes(started?1:0)
        events.emit("shutdown")
    })

it.each([true,false])("preserva somente a morte terminal na pausa, cache pronto: %s", async (warm)=>{
    const {director, actor, events, sources}=fixture()
    if(warm) await settle()
    director.emit("heal",actor,actor)
    director.emit("death",actor,actor)
    director.terminal([{unit:actor}])
    director.result("defeat","gold")
    events.emit("gamestate","idle")
    events.emit("pause")
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["death"])
    const death=sources.at(-1)!
    expect(death.stop).not.toHaveBeenCalled()
    events.emit("shutdown")
    expect(death.stop).toHaveBeenCalledOnce()
})

it("sinaliza o fim ao vivo sem promover a morte de um inimigo e arbitra uma única vez", async () => {
    const {director, events, actor, scene} = fixture()
    scene.isAdventureReplica = true
    await settle()
    const metrics = vi.fn()
    events.on("audio-metric",metrics)
    director.play("death",actor,{x:1} as Creature)
    director.terminal([{unit:actor}])
    director.result("defeat","gameOver")
    director.result("defeat","gold")
    events.emit("gamestate","idle")
    events.emit("pause")
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["gameOver"])
    expect(metrics.mock.calls.map(([k])=>k).filter(k=>k.startsWith("result_"))).toEqual([
        "result_confirmed","result_played","result_duplicate","result_conflict"
    ])
})

it.each([true,false])("pausa comum interrompe vitória e cancela a decodificação; cache pronto: %s", async warm => {
    const {director, events, sources} = fixture()
    if (warm) await settle()
    director.progression.victory(true)
    expect(sources).toHaveLength(warm ? 1 : 0)
    events.emit("pause")
    expect(director.mixer!.voices.size).toBe(0)
    await settle()
    if (warm) expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(director.mixer!.voices.size).toBe(0)
    events.emit("resume")
    director.progression.victory(true)
    await settle()
    expect(sources).toHaveLength(warm ? 1 : 0)
})

it("cancelamento da vitória também remove os complementos agendados", async () => {
    const {director, events, sources} = fixture()
    await settle()
    vi.useFakeTimers()
    try {
        director.progression.victory(true)
        events.emit("pause")
        events.emit("resume")
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(1)
        expect(director.mixer!.voices.size).toBe(0)
    } finally { vi.useRealTimers() }
})

it.each(["mute","context"])("prepara o cache ao recuperar áudio via %s e antecipa mesmo após atraso", async recovery => {
    audioSettings.update({muted:true},false)
    const {director, context, sources} = fixture()
    const cache = director.mixer!.cache
    const [first, second] = sounds.roundStart.files
    expect(cache.status(first)).toBe("sob demanda")
    vi.useFakeTimers()
    try {
        context.decodeAudioData.mockImplementation(() => new Promise(resolve =>
            setTimeout(() => resolve({length:100,numberOfChannels:2}), budget.late + 1)))
        if (recovery === "context") context.state = "suspended"
        audioSettings.update(defaults,false)
        if (recovery === "context") {
            context.state = "running"
            context.dispatchEvent(new Event("statechange"))
        }
        expect(cache.status(first)).toBe("carregando")
        director.progression.start(1)
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(0)
        for (const file of [second,sounds.levelUp.files[0],sounds.roundVictory.files[0]])
            expect(cache.status(file)).toBe("pronto")
        vi.advanceTimersByTime(sounds.roundStart.groupMs)
        director.progression.start(2)
        expect(sources).toHaveLength(1)
        expect([...director.mixer!.voices].map(v=>v.file)).toEqual([second])
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(1)
    } finally { vi.useRealTimers() }
})

it("descarta decodificação na restauração e volta a tocar apenas na rodada seguinte", async () => {
    const {director, events, sources} = fixture()
    director.progression.victory(true)
    director.resetProgression()
    await settle()
    expect(sources).toHaveLength(0)
    events.emit("gamestate","fighting")
    director.progression.start(2)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["roundStart"])
})

it("falha de carregamento não repete o resultado nem impede o próximo", async () => {
    const {director, events, sources} = fixture()
    await settle()
    const metrics = vi.fn()
    events.on("audio-metric",metrics)
    vi.spyOn(director.mixer!.cache,"ready").mockReturnValueOnce(undefined)
    vi.spyOn(director.mixer!.cache,"get").mockResolvedValueOnce(undefined)
    director.progression.loss(true)
    await settle()
    expect(metrics).toHaveBeenCalledWith("result_dropped",1)
    director.progression.loss(true)
    expect(sources).toHaveLength(0)
    events.emit("gamestate","fighting")
    director.progression.loss(true)
    await settle()
    expect(sources).toHaveLength(1)
})

it("expulsa golpe comum por perigo local e contabiliza expulsão e recusa",async()=>{
    const {director,actor,events}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    const enemy={x:300,y:0} as Creature
    for(let i=0;i<sounds.arrowHit.limit;i++) director.emit("arrowHit",{x:i*200,y:0},actor)
    await settle()
    director.emit("arrowHit",{x:1400,y:0},enemy)
    await settle()
    expect(director.dropped).toBe(1)
    director.emit("arrowHit",actor,enemy,false,actor)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.priority)).toContain(1)
    events.emit("pause")
    expect(director.dropped).toBe(2)
    expect(metrics.mock.calls.filter(([m])=>m==="dropped")).toHaveLength(2)
})

it("prioriza o contato no herói quando outras famílias ocupam todo o canal",async()=>{
    const {director,actor}=fixture()
    const voices=director.mixer!.voices
    let n=0
    for(const key of ["slash","steel","block","arrow","fireball","fireHit"] as const) {
        for(let i=0;i<sounds[key].limit && n<budget.combat;i++) {
            director.emit(key,{x:200*n++,y:0},actor)
        }
    }
    await settle()
    expect(voices.size).toBe(budget.combat)
    expect(director.dropped).toBe(0)
    director.emit("arrowHit",actor,{x:500,y:0} as Creature,false,actor)
    await settle()
    expect(voices.size).toBe(budget.combat)
    expect([...voices].some(v=>v.key==="arrowHit" && v.priority===1)).toBe(true)
    expect(director.dropped).toBe(1)
})

it("agrupa uma área só depois de iniciar a voz representativa",async()=>{
    const {director,events,actor}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    director.emit("hit-cut-bone",actor,actor,false,actor)
    director.emit("hit-cut-stone",actor,actor,false,actor)
    expect(metrics.mock.calls.flat()).not.toContain("impact_grouped")
    await settle()
    expect(metrics).toHaveBeenCalledWith("impact_played",1)
    expect(metrics).toHaveBeenCalledWith("impact_grouped",1)
    expect(director.mixer!.voices.size).toBe(1)
})

it("uma salva mantém a prioridade do herói mesmo com um crítico anterior em outro alvo",async()=>{
    const {director,actor,sources}=fixture()
    const enemy={x:10,y:3} as Creature
    director.emit("critical-pierce-flesh",enemy,enemy,false,enemy,12)
    director.emit("arrowHit",actor,enemy,false,actor,12)
    director.emit("absorb",enemy,enemy,false,enemy,12)
    await settle()
    expect(sources).toHaveLength(1)
    expect([...director.mixer!.voices][0]).toMatchObject({key:"arrowHit",priority:1})
    expect(director.grouped).toBe(2)
})

it("a salva ainda agrupa após o fim do primeiro som e deixa passar uma ameaça local posterior",async()=>{
    const {director,scene,actor,sources}=fixture()
    const enemy={x:10,y:3} as Creature
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    try{
        director.emit("arrowHit",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources[0].start).toHaveBeenCalledOnce()
        clock.mockReturnValue(1160)
        scene.combatClock.nowMs=160
        director.emit("hit-pierce-bone",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources).toHaveLength(1)
        sources[0].onended!()
        expect(director.mixer!.voices.size).toBe(0)
        clock.mockReturnValue(1800)
        scene.combatClock.nowMs=800
        director.emit("absorb",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources).toHaveLength(1)
        director.emit("arrowHit",actor,enemy,false,actor,14)
        await settle()
        expect(sources).toHaveLength(2)
        expect([...director.mixer!.voices][0].priority).toBe(1)
        expect(director.grouped).toBe(2)
    }finally{clock.mockRestore()}
})

it("não atribui cobertura a uma área sem decodificação nem mistura ocorrências",async()=>{
    const {director,events,actor,context}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    context.decodeAudioData.mockRejectedValue(new Error("invalid"))
    for(const id of [1,1,2]) director.emit("hit-crush-stone",actor,actor,false,actor,id)
    await settle()
    expect(metrics).toHaveBeenCalledWith("impact_dropped",2)
    expect(metrics).toHaveBeenCalledWith("impact_dropped",1)
    expect(metrics.mock.calls.flat()).not.toContain("impact_grouped")
})

it("isola efeitos persistentes por identidade inclusive durante a decodificação",async()=>{
    const {director,actor,events}=fixture()
    const original=sounds.freeze.mode
    try {
        sounds.freeze.mode="persistent"
        for(const id of ["a","a","b","c"]) director.startPersistent(id,"freeze",actor,actor)
        director.stopPersistent("c")
        await settle()
        expect(director.mixer!.voices.size).toBe(2)
        director.mixer!.ctx.dispatchEvent(new Event("statechange"))
        expect(director.mixer!.voices.size).toBe(2)
        events.emit("pause")
        expect(director.mixer!.voices.size).toBe(0)
        director.stopPersistent("a")
        director.stopPersistent("a")
        events.emit("resume")
        await settle()
        expect(director.mixer!.voices.size).toBe(1)
        director.stopPersistent("b")
        expect(director.mixer!.voices.size).toBe(0)
    } finally { sounds.freeze.mode=original }
})

it("compartilha downloads e permite nova tentativa após falha de rede ou de decodificação", async () => {
    const { director, context, fetch } = fixture()
    const cache = director.mixer!.cache
    await settle()
    fetch.mockClear()
    fetch.mockRejectedValueOnce(Error())
    const file = sounds.arrow.files[1]
    await Promise.all([cache.get(file), cache.get(file)])
    expect(fetch).toHaveBeenCalledOnce()
    expect(cache.status(file)).toBe("falha de rede")
    context.decodeAudioData.mockRejectedValueOnce(Error())
    await cache.get(file, true)
    expect(cache.status(file)).toBe("falha de decodificação")
    await cache.get(file, true)
    expect(cache.status(file)).toBe("pronto")
})
