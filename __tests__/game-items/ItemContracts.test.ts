import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"

const root = process.cwd()
const itemsDir = join(root, "src/game/systems/Items")
const itemPath = join(itemsDir, "Item.ts")
const itemRegistryPath = join(itemsDir, "ItemRegistry.ts")
const contextPath = join(root, "aicontext/game-items.md")
const completedContextPath = join(root, "aicontext/game-items-completed.md")
const artifactsContextPath = join(root, "aicontext/game-items-artifacts.md")

type ItemCategory = "components" | "completed" | "artifact"

function readSource(path: string) {
    return readFileSync(path, "utf8")
}

function itemFiles(category: ItemCategory) {
    return readdirSync(join(itemsDir, category))
        .filter((file) => file.endsWith(".ts"))
        .sort()
}

function className(file: string) {
    return basename(file, ".ts")
}

function keyFromClass(name: string) {
    return name.toLowerCase()
}

describe("Item aicontext", () => {
    it("documents item systems and item catalogs without numeric balance values", () => {
        const context = readSource(contextPath)

        for (const heading of ["### Item", "### ItemRegistry", "### Components", "### Completed Items", "### Artifacts", "### Inventory", "### Drag Tooltip And Snap", "### Thiefsgloves"]) {
            expect(context).toContain(heading)
        }

        expect(context).not.toMatch(/[0-9]/)
        expect(context).not.toContain("%")
    })

    it("documents completed items without numeric balance values", () => {
        const completedContext = readSource(completedContextPath)

        expect(completedContext).not.toMatch(/[0-9]/)
        expect(completedContext).not.toContain("%")
    })

    it("documents artifact items without numeric balance values", () => {
        const artifactsContext = readSource(artifactsContextPath)

        expect(artifactsContext).not.toMatch(/[0-9]/)
        expect(artifactsContext).not.toContain("%")
    })
})

describe("Item base contracts", () => {
    it("manages tooltip, merge cache, sprite lifecycle, drag, snap, drop, and sync", () => {
        const source = readSource(itemPath)

        expect(source).toContain("export class Item")
        expect(source).toContain("static resetTooltip()")
        expect(source).toContain("EventBus.emit(\"item-tooltip\", null)")
        expect(source).toContain("static getMergeResult")
        // Merge previews are plain registry metadata: no item instance is created or cached.
        expect(source).toContain("ItemRegistry.describe(result)")
        expect(source).not.toContain("mergeResultCache")
        expect(source).not.toMatch(/ItemRegistry\.create\(result/)
        expect(source).toContain("ItemRegistry.getCombinationResult")
        expect(source).toContain("static isThiefsGloves")
        expect(source).toContain("temporarySource?: \"thiefsgloves\"")
        expect(source).toContain("if (!dataOnly)")
        expect(source).toContain("this.handleMouseEvents()")
        expect(source).toContain("this.sprite.once(\"destroy\"")
        expect(source).toContain("scene.events.once(\"gameover\"")
        expect(source).toContain("applyModifier(_creature: Creature)")
        expect(source).toContain("afterApplying(_characters: Creature[])")
        expect(source).toContain("cleanup(_creature: Creature)")
        expect(source).toContain("handleMouseEvents(): void")
        expect(source).toContain("this.scene.input.setDraggable(this.sprite)")
        expect(source).toContain("if (!this.dragSession.begin(this.scene.state)) return")
        expect(source).toContain("handleCreatureOnPoint")
        expect(source).toContain("handleItemOnPoint")
        expect(source).toContain("removeDragHandlers()")
        expect(source).toContain("snapToCreature(creature: Creature)")
        expect(source).toContain("store()")
        expect(source).toContain("syncPosition(creature: Creature")
    })
})

describe("Item data-only construction", () => {
    it("forwards dataOnly from every registered item class to Item", () => {
        for (const category of ["components", "completed", "artifact"] as const) {
            for (const file of itemFiles(category)) {
                const source = readSource(join(itemsDir, category, file))

                expect(source, `${category}/${file}`).toContain("constructor(scene: Game, _texture?: string, dataOnly = false)")
                expect(source, `${category}/${file}`).toMatch(/super\(scene, "item-[a-z]+", dataOnly\)/)
            }
        }
    })

    it("keeps data-only items free of sprites while describing registry metadata", () => {
        const item = readSource(itemPath)
        const registry = readSource(itemRegistryPath)

        expect(item).toContain("if (!dataOnly)")
        expect(item).toContain("if (!this.sprite) return")
        expect(registry).toContain("static describe(name: string): ItemMetadata")
        expect(registry).toContain("toItemMetadata(ItemClass.metadata)")
        expect(registry).not.toMatch(/describe[\s\S]*new ItemClass\([\s\S]*static entries/)
        expect(registry).toContain("private static metadataCache: Map<string, ItemMetadata>")
    })
})

describe("ItemRegistry contracts", () => {
    it("registers item categories, recipes, creation, random selection, and recipe lookup", () => {
        const source = readSource(itemRegistryPath)

        expect(source).toContain("private static componentRegistry")
        expect(source).toContain("private static completedRegistry")
        expect(source).toContain("private static artifactRegistry")
        expect(source).toContain("private static registry")
        expect(source).toContain("private static recipes")
        expect(source).toContain("static registerArtifact")
        expect(source).toContain("static registerComponent")
        expect(source).toContain("static registerCompleted")
        expect(source).toContain("this.recipes.push")
        expect(source).toContain("static create")
        expect(source).toContain("throw new Error(`Item class not found: ${name}`)")
        expect(source).toContain("static entries")
        expect(source).toContain("static components")
        expect(source).toContain("static completed")
        expect(source).toContain("static artifacts")
        expect(source).toContain("static randomComponent")
        expect(source).toContain("static randomCompleted")
        expect(source).toContain("static randomArtifact")
        expect(source).toContain("static merge")
        expect(source).toContain("static getCombinationResult")
        expect(source).toContain("static isComponent")
        expect(source).toContain("static isArtifact")
        expect(source).toContain("static getComponentRecipes")
    })

    it.each(itemFiles("components"))("registers component %s", (file) => {
        const registrySource = readSource(itemRegistryPath)
        const name = className(file)

        expect(registrySource).toContain(`import { ${name} }`)
        expect(registrySource).toContain(`ItemRegistry.registerComponent("${keyFromClass(name)}", ${name})`)
    })

    it.each(itemFiles("completed"))("imports completed item %s", (file) => {
        const registrySource = readSource(itemRegistryPath)
        const name = className(file)

        expect(registrySource).toContain(`import { ${name} }`)
    })

    it("completed item registrations point to existing completed item files", () => {
        const registrySource = readSource(itemRegistryPath)
        const files = new Set(itemFiles("completed").map(className))
        const registeredClasses = Array.from(registrySource.matchAll(/ItemRegistry\.registerCompleted\("[^"]+", (\w+)/g)).map((match) => match[1])

        expect(registeredClasses.length).toBeGreaterThan(0)
        for (const registeredClass of registeredClasses) {
            expect(files.has(registeredClass)).toBe(true)
        }
    })

    it.each(itemFiles("artifact"))("registers artifact %s", (file) => {
        const registrySource = readSource(itemRegistryPath)
        const name = className(file)

        expect(registrySource).toContain(`import { ${name} }`)
        expect(registrySource).toContain(`ItemRegistry.registerArtifact("${keyFromClass(name)}", ${name})`)
    })
})

describe("individual item file contracts", () => {
    it.each([
        ...itemFiles("components").map((file) => ["components", file] as const),
        ...itemFiles("completed").map((file) => ["completed", file] as const),
        ...itemFiles("artifact").map((file) => ["artifact", file] as const),
    ])("%s/%s extends Item and defines display metadata", (category, file) => {
        const source = readSource(join(itemsDir, category, file))
        const name = className(file)

        expect(source).toMatch(new RegExp(`export class ${name} extends Item`))
        // Display data is a static definition read without constructing the item.
        expect(source).toContain("static override readonly metadata: ItemMetadata = {")
        expect(source).toContain(`key: "${keyFromClass(name)}"`)
        expect(source).toContain("name: ")
        expect(source).toContain("descriptionLines: [")
        expect(source).not.toMatch(/^    (key|name|descriptionLines) = /m)
        expect(source).toContain("constructor(scene: Game")
        expect(source).toContain("super(scene, \"item-")
    })

    it.each([
        ...itemFiles("completed").map((file) => ["completed", file] as const),
        ...itemFiles("artifact").map((file) => ["artifact", file] as const),
    ])("%s/%s cleans registered listeners when it owns event handlers", (category, file) => {
        const source = readSource(join(itemsDir, category, file))
        const ownsHandlers = source.includes("eventHandlers") || source.includes(".on(") || source.includes("scene.events.on")

        if (!ownsHandlers) {
            expect(source).toBeTruthy()
            return
        }

        expect(source).toContain("cleanup")
        expect(source).toMatch(/\.off\(|scene\.events\.off/)
    })

    it.each([
        ...itemFiles("completed").map((file) => ["completed", file] as const),
        ...itemFiles("artifact").map((file) => ["artifact", file] as const),
    ])("%s/%s must call cleanup for any registered event listeners", (category, file) => {
        const source = readSource(join(itemsDir, category, file))
        const registersCreatureEvents = source.includes("creature.on(") || source.includes("creature.once(")
        const registersSceneEvents = source.includes("scene.events.on(") || source.includes("scene.events.once(")

        if (!registersCreatureEvents && !registersSceneEvents) {
            expect(source).toBeTruthy()
            return
        }

        expect(source).toContain("cleanup(creature: Creature)")

        if (registersCreatureEvents) {
            expect(source).toMatch(/creature\.off\(|creature\.once\("destroy"/)
        }
        if (registersSceneEvents) {
            expect(source).toContain("scene.events.off(")
        }
    })
})
