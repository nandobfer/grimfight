import { expect, it, vi } from "vitest"
import { CommerceAudio } from "../../src/game/systems/Audio/CommerceAudio"
import type { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { itemMaterials, materialCue } from "../../src/game/systems/Audio/ItemSoundMaterial"

it("distingue manipulação, cancelamento, recusa, repetição bloqueada e voz duplicada", () => {
    const count = vi.fn(), play = vi.fn()
    const audio = new CommerceAudio({play} as unknown as AudioDirector, count)
    const gesture = {}
    audio.touch("lift","sword")
    audio.settle("cancelled")
    audio.settle("refused",undefined,undefined,gesture)
    audio.settle("buy",undefined,undefined,gesture)
    expect(play.mock.calls.map(c=>c[0])).toEqual(["liftMetal","refused"])
    expect(count).toHaveBeenCalledWith("trade_blocked")
    play.mock.calls[1][4].trade("started","buy")
    expect(count).toHaveBeenCalledWith("trade_false_success")
    audio.settle("buy")
    const callback = play.mock.calls[2][4].trade
    callback("started","buy")
    callback("started","buy")
    expect(count).toHaveBeenCalledWith("trade_duplicates")
    expect(count.mock.calls.filter(([k])=>k==="trade_confirmed")).toHaveLength(1)
})

it("cada objeto tem um material e dois contatos distintos", () => {
    const keys = Object.values(itemMaterials).flatMap(s=>s.split(" "))
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) expect(materialCue("lift",key)).not.toBe(materialCue("land",key))
})
