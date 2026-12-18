import { expect } from "vitest"
import { Game } from "../../src/game/scenes/Game"
import { ColdHit } from "../../src/game/fx/ColdHit"
import { Frozen } from "../../src/game/fx/Frozen"
import { permissive } from "./phaserRuntimeStub"

/** Use the game's damage dispatcher and observe sprites as they enter the display list. */
export function observeColdContacts(scene: Game) {
    const contacts: ColdHit[] = []
    const prisons: Frozen[] = []
    const animations = new Map<ColdHit, string>()
    Object.assign(scene, {
        onHitFx: Game.prototype.onHitFx,
        add: permissive({
            existing(sprite: unknown) {
                if (sprite instanceof Frozen) prisons.push(sprite)
                if (sprite instanceof ColdHit) {
                    contacts.push(sprite)
                    Object.assign(sprite, { play: (key: string) => animations.set(sprite, key) })
                }
                return sprite
            },
        }),
    })
    return (target: { x: number; y: number }, count: number) => {
        expect(prisons).toHaveLength(0)
        expect(contacts).toHaveLength(count)
        for (const hit of contacts.splice(0)) {
            expect([hit.x, hit.y, hit.sprite, animations.get(hit)]).toEqual([target.x, target.y, "fx-coldhit", "rig:fx-coldhit:contact"])
            hit.emit("animationcomplete")
        }
    }
}
