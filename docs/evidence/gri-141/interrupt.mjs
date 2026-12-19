// Invoked inside the same controlled Phaser scene as the before/after trace.
export async function interrupt(page) {
    return page.evaluate(async () => {
        game.loop.sleep()
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const s = game.scene.getScene("Game")
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const a = CharacterRegistry.create("antonio", s, "a"),
            z = MonsterRegistry.create("zombie", s)
        s.playerTeam.add(a)
        s.enemyTeam.add(z)
        const parts = () => s.children.list.filter((o) => o.texture?.key.startsWith("fx-antonio-"))
        const listeners = () => s.events.listenerCount("postupdate")
        const base = listeners(),
            results = []
        let time = performance.now()
        for (const phase of ["egg", "hatch", "antling"]) {
            for (const u of [a, z]) {
                u.refreshStats()
                u.newTarget = u.withTargetUpdate = () => {}
                u.body.reset(350, u === a ? 450 : 330)
            }
            s.roundFlow.start()
            a.target = z
            z.maxHealth = z.health = 10000
            a.landAttack()
            if (phase !== "egg") {
                for (let i = 0; i < 20 && !a.antlings.length; i++) a.regenMana(1000)
            }
            if (phase === "antling") {
                s.scene.pause()
                const elapsed = a.antlings[0].elapsed
                game.step((time += 20), 20)
                game.step((time += 20), 20)
                if (a.antlings[0].elapsed !== elapsed) throw Error("pause")
                s.scene.resume()
                for (let i = 0; i < 24; i++) game.step((time += 20), 20)
                if (a.antlings[0].elapsed === elapsed) throw Error("resume")
            }
            const active = parts().map((o) => o.texture.key)
            if (!active.includes(`fx-antonio-${phase}`)) throw Error(`missing ${phase}`)
            s.changeState("idle")
            s.disposeRoundResources()
            const remaining = parts().length,
                extraListeners = listeners() - base
            if (remaining || extraListeners || a.antlings.length || a.eggs.size) throw Error(`leak ${phase}`)
            results.push({ phase, active, remaining, extraListeners })
        }
        return results
    })
}
