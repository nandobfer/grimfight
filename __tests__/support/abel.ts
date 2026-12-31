import { setup } from "./bolor"
import { Abel } from "../../src/game/creature/classes/Abel"
import { installAnimationClock } from "./phaserAnimationClock"
import type { FakeAnimationManager } from "./fakeAnimationManager"

export function arena() {
    const world = setup()
    const a = world.addPlayer(new Abel(world.scene, "abel"))
    a.target = world.z
    a.visible = true
    world.ids.set(a, "abel")
    return { ...world, a }
}

/** Keep the same enemy in reach while Phaser advances the swing before each decision. */
export function duel() {
    const world = arena()
    const { a, scene } = world
    const manager = scene.anims as unknown as FakeAnimationManager
    const clock = installAnimationClock(a, [...manager.animations.values()].map(anim => ({
        key: anim.key, frames: anim.frames.length,
    })))
    const step = () => {
        clock.step(16)
        a.update(clock.now, 16)
    }
    const until = (done: () => boolean) => {
        const deadline = clock.now + 30000
        while (!done()) {
            if (clock.now >= deadline) throw Error(`Abel: mana ${a.mana}/${a.maxMana}, animação ${clock.state.currentAnim?.key}`)
            step()
        }
    }
    return { ...world, clock, step, until }
}
