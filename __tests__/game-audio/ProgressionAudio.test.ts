import { afterEach, expect, it, vi } from "vitest"
import { ProgressionAudio } from "../../src/game/systems/Audio/ProgressionAudio"

function setup() {
    vi.useFakeTimers()
    const play = vi.fn(), result = vi.fn(() => true)
    const audio = new ProgressionAudio({ play, result, canSignal: () => true })
    return { audio, result, calls: () => play.mock.calls.map(([key]) => key) }
}
afterEach(() => { vi.useRealTimers() })

it("agrupa níveis, separa ataques e registra uma única recompensa de vários lotes", () => {
    const {audio, calls, result} = setup()
    audio.start(1)
    audio.start(1)
    audio.grantLoot()
    audio.grantLoot()
    audio.credit()
    audio.victory()
    expect(calls()).toEqual(["roundStart"])
    expect(result).toHaveBeenCalledExactlyOnceWith("victory","roundVictory")
    vi.runAllTimers()
    expect(calls()).toEqual(["roundStart","gold","floorClear","reward"])
    expect(audio.level(3)).toBe(2)
    expect(audio.level()).toBe(1)
    vi.runAllTimers()
    expect(calls().filter(k=>k==="levelUp")).toHaveLength(1)
})

it("uma nova rodada cancela detalhes antigos e limpa a concessão anterior", () => {
    const {audio, calls, result} = setup()
    audio.start(1)
    audio.credit()
    audio.victory(true)
    audio.start(2)
    audio.loss(true)
    vi.runAllTimers()
    expect(calls()).toEqual(["roundStart","roundStart"])
    expect(result).toHaveBeenLastCalledWith("defeat","gameOver")
})

it("separa nível recebido junto do chefe e agrupa prêmios", () => {
    const {audio,calls} = setup()
    audio.level(4)
    audio.victory(true)
    audio.reward()
    expect(calls()).toEqual([])
    vi.advanceTimersToNextTimer()
    expect(calls()).toEqual(["levelUp"])
    vi.runAllTimers()
    expect(calls()).toEqual(["levelUp","floorClear","reward"])
})
