import { setup } from "./bolor"
import { Abel } from "../../src/game/creature/classes/Abel"

export function arena() {
    const world = setup()
    const a = world.addPlayer(new Abel(world.scene, "abel"))
    a.target = world.z
    a.visible = true
    world.ids.set(a, "abel")
    return { ...world, a }
}
