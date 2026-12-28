import { it, vi, afterEach, expect } from "vitest"
import { NavigationAudio } from "../../src/game/systems/Audio/NavigationAudio"
import { audioSettings, defaults } from "../../src/game/systems/Audio/AudioSettings"
import { AudioMixer, budget } from "../../src/game/systems/Audio/AudioMixer"
import { navigationSounds } from "../../src/game/systems/Audio/NavigationSounds"

const settle = () => new Promise<void>(resolve => setImmediate(resolve))
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    audioSettings.update(defaults, false)
    vi.unstubAllGlobals()
})
function setup() {
    vi.stubGlobal("document",Object.assign(new EventTarget(),{hasFocus:()=>true}))
    vi.stubGlobal("window",new EventTarget())
    const source = {connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()}
    const param = {value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()}
    const resume = vi.fn(async (): Promise<void> => {ctx.state="running"})
    const ctx = Object.assign(new EventTarget(), {
        state:"running", currentTime:0, destination:{}, close:vi.fn(async()=>{}),
        resume,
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
        nav.play("uiInvite")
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

it.each([true,false])("preserva uma recusa sem gesto até onended (cena instalada: %s)", async installed => {
    const {nav,ctx,source,metric} = setup()
    nav.enable()
    await settle()
    const context = nav.launch()!
    const scene: {debug:boolean; mixer?:AudioMixer} = {debug:false}
    if (installed) scene.mixer = nav.attach(scene,context,context.destination,vi.fn())
    vi.stubGlobal("navigator",{userActivation:{isActive:false}})
    const game = {
        pause:vi.fn(),
        destroy:vi.fn(() => {
            scene.mixer?.dispose()
            nav.detach(scene)
            nav.release(context)
        }),
    }
    const voice = vi.spyOn(ctx,"createBufferSource")
    nav.returnToMenu("uiReject")
    nav.destroyGame(game)
    expect(source.start).toHaveBeenCalledOnce()
    expect(game.destroy).not.toHaveBeenCalled()
    expect(source.stop).not.toHaveBeenCalled()
    const playing = voice.mock.results[0].value
    playing.onended()
    await settle()
    expect(playing.onended).toBeNull()
    expect(game.destroy).toHaveBeenCalledExactlyOnceWith(true)
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","accepted","responded"])
})

it.each([20, 2 * budget.late])("não credita ao primeiro gesto o desbloqueio após %i ms no segundo", async delay => {
    vi.useFakeTimers()
    const {nav,ctx,metric} = setup()
    ctx.state = "suspended"
    let finish!: () => void
    ctx.resume.mockImplementationOnce(() => new Promise<void>(resolve => {finish = resolve}))
    nav.enable()
    nav.enable(true)
    expect(ctx.resume).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(delay)
    if (delay > budget.late) expect(metric).toHaveBeenCalledWith("unlock_failed")
    nav.enable()
    finish()
    await vi.advanceTimersByTimeAsync(500)
    nav.play("uiOpen")
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","unlock_failed","accepted","responded"])
    nav.release()
})

it("encerra a primeira tentativa na captura do segundo gesto antes de o Phaser retomar o contexto", async () => {
    vi.useFakeTimers()
    const {nav,ctx,metric} = setup()
    const listeners = vi.spyOn(window, "addEventListener")
    const stop = nav.mount()
    const gesture = listeners.mock.calls.find(([name]) => name === "keydown")![1] as EventListener
    ctx.state = "suspended"
    let finish!: () => void
    ctx.resume.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    gesture({ type: "keydown", isTrusted: true } as Event)
    const context = nav.launch()!
    await vi.advanceTimersByTimeAsync(budget.late / 2)
    gesture({ type: "keydown", isTrusted: false } as Event)
    gesture({ type: "click", isTrusted: true } as Event)
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt"])
    gesture({ type: "keydown", isTrusted: true } as Event)
    expect(ctx.resume).toHaveBeenCalledOnce()
    await context.resume()
    finish()
    await vi.advanceTimersByTimeAsync(budget.late)
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","unlock_failed"])
    stop()
})

it("mede a falha no início do segundo toque antes do resume do Phaser e do touchend", async () => {
    vi.useFakeTimers()
    const {nav,ctx,metric} = setup()
    const listeners = vi.spyOn(window, "addEventListener")
    const stop = nav.mount()
    const capture = (type: string, isTrusted = true) => {
        const registration = listeners.mock.calls.find(([name,,opts]) =>
            name === type && typeof opts === "object" && opts?.capture)
        const handler = registration?.[1] as EventListener | undefined
        handler?.({type, isTrusted} as Event)
    }
    ctx.state = "suspended"
    let finish!: () => void
    ctx.resume.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    capture("touchstart")
    expect(ctx.resume).not.toHaveBeenCalled()
    capture("touchend")
    const context = nav.launch()!
    await vi.advanceTimersByTimeAsync(budget.late / 2)
    capture("touchstart", false)
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt"])
    capture("touchstart")
    expect(ctx.resume).toHaveBeenCalledOnce()
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt", "unlock_failed"])
    await context.resume() // Phaser: body.touchstart
    finish()
    await vi.advanceTimersByTimeAsync(budget.late)
    capture("touchend")
    expect(ctx.resume).toHaveBeenCalledTimes(2)
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt", "unlock_failed"])
    stop()
})

it("toca C fora do cache quando B falha após A, sem repetir A nem duplicar a resposta", async () => {
    const {nav,metric} = setup()
    let time = 0
    vi.spyOn(performance,"now").mockImplementation(() => time)
    nav.enable()
    await settle()
    const ctx = nav.launch()!
    const scene: {debug:boolean; mixer?:AudioMixer} = {debug:false}
    const mixer = scene.mixer = nav.attach(scene,ctx,ctx.destination,vi.fn())
    const [a,b,c] = navigationSounds.uiBack.files
    await mixer.cache.get(a)
    nav.play("uiBack")
    expect([...mixer.voices].map(v => v.file)).toEqual([a])
    mixer.stop()
    time += 300
    expect(mixer.cache.ready(c)).toBeUndefined()
    const load = mixer.cache.get.bind(mixer.cache)
    const get = vi.spyOn(mixer.cache,"get").mockImplementation(file => file === b ? Promise.resolve(undefined) : load(file))
    nav.play("uiBack")
    await settle()
    expect(get.mock.calls.map(([file]) => file)).toEqual([b,c])
    expect([...mixer.voices].map(v => v.file)).toEqual([c])
    expect(metric.mock.calls.flat()).toEqual(["unlock_attempt","accepted","responded","accepted","responded"])
    mixer.dispose()
    nav.detach(scene)
    nav.release()
})

it("usa alternativas prontas e só avança após início real, mesmo com dois atrasos", async () => {
    const {nav,metric} = setup()
    let time = 0
    vi.spyOn(performance,"now").mockImplementation(() => time)
    nav.enable()
    await settle()
    const ctx = nav.launch()!
    const scene: {debug:boolean; mixer?:AudioMixer} = {debug:false}
    const mixer = scene.mixer = nav.attach(scene,ctx,ctx.destination,vi.fn())
    const [a,b,c] = navigationSounds.uiOpen.files
    const buffer = mixer.cache.ready(a)!
    expect(mixer.cache.ready(b)).toBeTruthy()
    expect(mixer.cache.ready(c)).toBeTruthy()
    const heard: string[] = []
    const open = () => {
        time += 300
        nav.play("uiOpen")
        for (const voice of mixer.voices) {
            heard.push(voice.file)
            voice.stop()
        }
    }
    open()
    const ready = vi.spyOn(mixer.cache,"ready").mockImplementation(file => file === a ? buffer : undefined)
    vi.spyOn(mixer.cache,"get").mockResolvedValue(buffer)
    for (let i=0;i<2;i++) {
        open()
        time += budget.late + 1
        await settle()
    }
    ready.mockImplementation(file => file === b ? undefined : buffer)
    open()
    ready.mockRestore()
    vi.spyOn(mixer,"start").mockReturnValueOnce(false)
    open()
    open()
    expect(heard).toEqual([a,c,a])
    expect(metric.mock.calls.flat().filter(key => key === "dropped")).toHaveLength(3)
    mixer.dispose()
    nav.detach(scene)
    nav.release()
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
