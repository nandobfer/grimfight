import { it, vi, afterEach, expect } from "vitest"
import { NavigationAudio } from "../../src/game/systems/Audio/NavigationAudio"
import { audioSettings, defaults } from "../../src/game/systems/Audio/AudioSettings"

const settle = () => new Promise<void>(resolve => setImmediate(resolve))
afterEach(() => {
    audioSettings.update(defaults, false)
    vi.unstubAllGlobals()
})
function setup() {
    vi.stubGlobal("document",Object.assign(new EventTarget(),{hasFocus:()=>true}))
    vi.stubGlobal("window",new EventTarget())
    const source = {connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()}
    const param = {value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()}
    const ctx = Object.assign(new EventTarget(), {
        state:"running", currentTime:0, destination:{}, close:vi.fn(async()=>{}),
        resume:vi.fn(async()=>{ctx.state="running"}),
        createGain:()=>({...source,gain:param}),
        createStereoPanner:()=>({...source,pan:param}),
        createDynamicsCompressor:()=>({...source,threshold:param,knee:param,ratio:param,attack:param,release:param}),
        createBufferSource:()=>({...source}),
        decodeAudioData:vi.fn(async()=>({length:4800,numberOfChannels:2})),
    })
    vi.stubGlobal("AudioContext",class { constructor(){return ctx} })
    const fetch = vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}))
    vi.stubGlobal("fetch",fetch)
    const nav = new NavigationAudio()
    const metric = nav.metric = vi.fn()
    return {nav,ctx,source,fetch,metric}
}

it("transfere o mesmo mixer em plena confirmação e desfaz a montagem sem fechar o contexto de Phaser", async()=>{
    const {nav,ctx,source,fetch,metric} = setup()
    nav.mount()()
    const stop = nav.mount()
    nav.enable()
    nav.enable()
    await settle()
    expect(fetch.mock.calls.length).toBeLessThan(48)
    nav.play("uiConfirm")
    const context = nav.launch()!
    expect(context).toBe(ctx)
    const scene = {debug:false}
    const mixer = nav.attach(scene,context,context.destination,vi.fn())
    expect(mixer.voices.size).toBe(1)
    expect(source.start).toHaveBeenCalledOnce()
    expect(source.stop).not.toHaveBeenCalled()
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","accepted","responded"])
    mixer.dispose()
    nav.detach(scene)
    stop()
    expect(ctx.close).not.toHaveBeenCalled()
})

it("recupera o desbloqueio, descarta decodificação vencida e separa silêncio de falha",async()=>{
    const {nav,ctx,source,metric} = setup()
    ctx.state = "suspended"
    ctx.resume.mockRejectedValueOnce(Error())
    nav.enable()
    await settle()
    nav.enable()
    await settle()
    nav.play("uiHero")
    nav.invalidate()
    await settle()
    audioSettings.update({...defaults,interface:0},false)
    nav.play("uiSelect")
    audioSettings.update(defaults,false)
    nav.play("uiPress")
    expect(source.start).toHaveBeenCalledOnce()
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","unlock_failed","accepted","dropped","accepted","muted","accepted","responded"])
    nav.release()
})

it("sem Web Audio a navegação continua e nenhum início é inventado",()=>{
    const {nav,metric} = setup()
    vi.stubGlobal("AudioContext",undefined)
    nav.enable()
    nav.play("uiMode")
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","unlock_failed","accepted","dropped"])
})

it("prioriza recusa pendente sobre botão e descarta o que excede a janela", async () => {
    const {nav,source,metric} = setup()
    const now = vi.spyOn(performance,"now").mockReturnValue(0)
    try {
        nav.enable()
        await settle()
        nav.play("uiReject")
        nav.play("uiPress")
        await settle()
        expect(source.start).toHaveBeenCalledOnce()
        nav.play("uiHero")
        now.mockReturnValue(1000)
        await settle()
        expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","accepted","accepted","dropped","responded","accepted","dropped"])
    } finally {
        now.mockRestore()
        nav.release()
    }
})

it("descarta vozes ao perder foco e permite novo gesto no menu após a partida", async () => {
    const {nav,ctx,source} = setup()
    const stop = nav.mount()
    nav.enable()
    await settle()
    nav.play("uiPress")
    vi.spyOn(document,"hasFocus").mockReturnValue(false)
    window.dispatchEvent(new Event("blur"))
    expect(source.stop).toHaveBeenCalledOnce()
    vi.mocked(document.hasFocus).mockReturnValue(true)
    window.dispatchEvent(new Event("focus"))
    const old = nav.launch()!
    const scene = {debug:false}
    const mixer = nav.attach(scene,old,old.destination,vi.fn())
    const fresh = Object.assign(new EventTarget(),ctx)
    vi.stubGlobal("AudioContext",class { constructor(){return fresh} })
    nav.returnToMenu("uiBack")
    nav.detach(scene)
    nav.release(old)
    mixer.dispose()
    await settle()
    expect(source.start).toHaveBeenCalledTimes(2)
    stop()
    expect(fresh.close).toHaveBeenCalledOnce()
})
