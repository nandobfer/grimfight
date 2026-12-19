import { EventEmitter } from "node:events"
import { vi } from "vitest"
import { createCombatArena } from "./combatArena"
import { Yue } from "../../src/game/creature/classes/Yue"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

interface Counter {
    duration: number
    ease: string
    onUpdate(t: { getValue(): number; progress: number }): void
    onComplete(): void
    onStop(): void
}

export function fireRayArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new EventEmitter(),
        render = new EventEmitter()
    const sprites: Phaser.GameObjects.Sprite[] = [],
        roots = new Set<Phaser.GameObjects.Sprite>()
    const counters: Counter[] = []
    const light = { setPosition: vi.fn() }
    const lights = { addLight: vi.fn(() => light), removeLight: vi.fn() }
    const clear = () => {
        for (const sprite of roots) sprite.destroy()
    }
    Object.assign(scene, {
        events,
        game: { events: render },
        lights,
        perRoundFx: {
            add(sprite: Phaser.GameObjects.Sprite) {
                roots.add(sprite)
                sprite.once("destroy", () => roots.delete(sprite))
            },
            remove(sprite: Phaser.GameObjects.Sprite) {
                roots.delete(sprite)
            },
            clear,
        },
    })
    const add = scene.add.sprite.bind(scene.add)
    Object.assign(scene.add, {
        sprite(x: number, y: number, key: string, frame: string) {
            const sprite = add(x, y, key, frame)
            sprite.texture.key = key
            sprite.setFrame = vi.fn().mockReturnValue(sprite)
            vi.spyOn(sprite, "setScale")
            sprites.push(sprite)
            return sprite
        },
    })
    Object.assign(scene.tweens, {
        addCounter(config: Counter) {
            counters.push(config)
            return scene.tweens.add({ ...config })
        },
    })
    const yue = arena.addPlayer(new Yue(scene, "a"), 10, 40) as Yue
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 310, 40)
    const hit = vi.spyOn(target, "takeDamage")
    const advance = (value: number, progress = value) => counters[0].onUpdate({ getValue: () => value, progress })
    return { ...arena, events, render, lights, light, sprites, counters, yue, target, hit, advance, clear }
}
