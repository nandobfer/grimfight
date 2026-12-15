import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ItemDragSession } from "../../src/game/systems/Items/ItemDragSession"

const root = process.cwd()

function readSource(path: string) {
    return readFileSync(join(root, path), "utf8")
}

describe("item drag session", () => {
    it("commits a gesture started and finished while preparing", () => {
        const session = new ItemDragSession()

        expect(session.begin("idle")).toBe(true)
        expect(session.isActive).toBe(true)
        expect(session.finish("idle")).toBe("commit")
        expect(session.isActive).toBe(false)
    })

    it("ignores a gesture started during combat", () => {
        const session = new ItemDragSession()

        expect(session.begin("fighting")).toBe(false)
        expect(session.isActive).toBe(false)
        expect(session.finish("fighting")).toBe("ignore")
        expect(session.finish("idle")).toBe("ignore")
    })

    it("ignores the release of a gesture cancelled because the combat started", () => {
        const session = new ItemDragSession()

        session.begin("idle")
        expect(session.cancel()).toBe(true)
        expect(session.isActive).toBe(false)
        expect(session.finish("fighting")).toBe("ignore")
    })

    it("cancels a gesture released after the combat started", () => {
        const session = new ItemDragSession()

        session.begin("idle")
        expect(session.finish("fighting")).toBe("cancel")
    })

    it("restores instead of dropping when the system cancels the touch", () => {
        const session = new ItemDragSession()

        session.begin("idle")
        expect(session.finish("idle", true)).toBe("cancel")
        expect(session.isActive).toBe(false)
    })

    it("works again in the next preparation after a cancellation", () => {
        const session = new ItemDragSession()

        session.begin("idle")
        session.cancel()

        expect(session.begin("idle")).toBe(true)
        expect(session.finish("idle")).toBe("commit")
    })

    it("reports no gesture to cancel when none is active", () => {
        expect(new ItemDragSession().cancel()).toBe(false)
    })
})

describe("item drag wiring", () => {
    it("routes every item gesture through the session and the player-intent methods", () => {
        const source = readSource("src/game/systems/Items/Item.ts")

        expect(source).toContain("this.dragSession.begin(this.scene.state)")
        expect(source).toContain("if (!this.dragSession.isActive) return")
        expect(source).toContain("this.dragSession.finish(this.scene.state, pointer.wasCanceled)")
        expect(source).toContain("character.requestEquip(this)")
        expect(source).toContain("this.user?.requestUnequip(this, deposit)")
        expect(source).toContain("cancelDrag()")
        expect(source).not.toContain("character.equipItem(this)")
        expect(source).not.toContain("this.user?.unequipItem(this")
    })

    it("cancels item drags when the combat starts", () => {
        const source = readSource("src/game/scenes/Game.ts")
        const changeState = source.slice(source.indexOf("changeState(state: GameState)"), source.indexOf("canRearrangeItems()"))

        expect(changeState).toContain("this.cancelItemDrags()")
        expect(source).toContain("item.cancelDrag()")
        expect(source).toContain("return canPlayerRearrangeItems(this.state)")
    })

    it("guards the player-intent methods with the preparation phase", () => {
        const creature = readSource("src/game/creature/Creature.ts")
        const monster = readSource("src/game/creature/monsters/Monster.ts")

        expect(creature).toContain("requestEquip(item: Item)")
        expect(creature).toContain("requestUnequip(item: Item, deposit?: ItemDeposit)")
        expect(creature.match(/if \(!this\.scene\.canRearrangeItems\(\)/g)?.length).toBeGreaterThanOrEqual(2)
        expect(creature).toContain("planItemTransfer")
        expect(creature).toContain("applyItemTransfer")
        expect(monster).toContain("override requestEquip")
        expect(monster).toContain("override requestUnequip")
    })

    it("unequips from the character sheet through the guarded method", () => {
        const source = readSource("src/ui/CharacterSheet/ItemContainer.tsx")

        expect(source).toContain("item.user?.requestUnequip(item)")
        expect(source).not.toContain(".unequipItem(")
    })
})
