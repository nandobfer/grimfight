import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")

function methodBody(source: string, signature: string) {
    const start = source.indexOf(signature)
    if (start < 0) throw new Error(`signature not found: ${signature}`)
    const open = source.indexOf("{", start + signature.length - 1)
    let depth = 0
    for (let i = open; i < source.length; i++) {
        if (source[i] === "{") depth++
        if (source[i] === "}") depth--
        if (depth === 0) return source.slice(open, i + 1)
    }
    throw new Error(`unbalanced body: ${signature}`)
}

describe("graphics preset selector (pause menu)", () => {
    const selector = read("src/ui/GameMenu/GraphicsQualitySelector.tsx")
    const menu = read("src/ui/GameMenu/GameMenu.tsx")

    it("is rendered by the pause menu", () => {
        expect(menu).toContain("<GraphicsQualitySelector />")
    })

    it("offers the three presets with their pt-BR labels", () => {
        expect(selector).toContain("GRAPHICS_PRESETS.map(")
        expect(selector).toContain("GRAPHICS_PRESET_LABELS[preset]")
        expect(selector).toContain("Qualidade gráfica")
    })

    it("only emits the intent; the scene applies and echoes the state", () => {
        expect(selector).toContain("EventBus.emit(UI_GRAPHICS_PRESET_EVENT, value)")
        expect(selector).not.toContain("saveGraphicsPreset")
        expect(selector).not.toContain("graphicsQuality")
    })

    it("subscribes in an effect, asks for the current state and cleans up", () => {
        expect(selector).toContain("EventBus.on(GRAPHICS_PRESET_EVENT, onState)")
        expect(selector).toContain("EventBus.emit(GET_GRAPHICS_PRESET_EVENT)")
        expect(selector).toContain("EventBus.off(GRAPHICS_PRESET_EVENT, onState)")
    })

    it("explains the Canvas limitation", () => {
        expect(selector).toContain("state.canvasLimited")
        expect(selector).toContain("Efeitos de luz e brilho indisponíveis neste dispositivo")
    })
})

describe("Game scene wiring of the graphics quality", () => {
    const game = read("src/game/scenes/Game.ts")

    it("creates the controller and the shared particle pool before any visual consumer", () => {
        const create = methodBody(game, "    create() {")
        const quality = create.indexOf("this.createGraphicsQuality()")
        expect(quality).toBeGreaterThan(-1)
        expect(quality).toBeLessThan(create.indexOf("this.createBackground()"))
        expect(create).toContain('this.createLight()')
        expect(create.indexOf("this.prepareFloor(fresh, saved)")).toBeGreaterThan(create.indexOf("this.createBackground()"))
        expect(methodBody(game, '    private prepareFloor(')).toContain('this.connectGraphicsQuality()')
    })

    it("registers arena atmosphere, particles and NPC glows and re-applies to every creature", () => {
        const connect = methodBody(game, "private connectGraphicsQuality()")
        for (const consumer of ["this.particleBursts", "this.arenaRig", "this.shopkeeper.npcGlow", "this.tavern.npcGlow"]) {
            expect(connect).toContain(`quality.register(${consumer})`)
        }
        expect(methodBody(game, "private createGraphicsQuality()")).toContain("collectDynamicConsumers: () => this.collectGraphicsCreatures()")
    })

    it("never disables the lights manager (Light2D objects would disappear)", () => {
        expect(game).not.toMatch(/lights\.disable\(/)
    })

    it("releases everything on dispose", () => {
        const dispose = methodBody(game, "disposeSceneBindings() {")
        expect(dispose).toContain("this.arenaRig?.dispose()")
        expect(dispose).toContain("this.particleBursts?.dispose()")
        expect(dispose).toContain("this.graphicsQuality?.dispose()")
    })
})

describe("post FX on demand", () => {
    it("characters no longer attach a permanent hover glow", () => {
        const character = read("src/game/creature/character/Character.ts")
        expect(methodBody(character, "handleMouseEvents(): void {")).not.toContain("postFX.addGlow")
        expect(character).toContain("new OnDemandGlow(this")
    })

    it("tavern and shopkeeper use the on-demand NPC glow", () => {
        const establishment = read("src/game/systems/Arena/ArenaInteractiveVisuals.ts")
        expect(establishment).not.toContain("postFX.addGlow")
        expect(establishment).toContain("new NpcGlow(this")

        for (const path of ["src/game/systems/Tavern.ts", "src/game/systems/Shopkeeper.ts"]) {
            const source = read(path)
            expect(source).not.toContain("postFX.addGlow")
            expect(source).toContain("extends ArenaEstablishment")
        }
    })
})
