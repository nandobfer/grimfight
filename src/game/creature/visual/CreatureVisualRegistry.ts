import { creatureRig, type RigKind } from "./CreatureRigCatalog"
import { JsonAtlasCreatureVisualDefinition } from "./JsonAtlasCreatureVisualDefinition"
import { ShapeshiftCreatureVisualDefinition } from "./ShapeshiftCreatureVisualDefinition"
import { CreatureVisualDefinition } from "./CreatureVisualDefinition"

export class CreatureVisualRegistry {
    private static registry = new Map<string, CreatureVisualDefinition>()

    static registerRig(name: string, kind: RigKind): void {
        const entry = creatureRig(name)
        if (entry.kind !== kind || entry.formOf) throw new Error(`Invalid ${kind} rig: ${name}`)
        const main = JsonAtlasCreatureVisualDefinition.fromRig(name)
        const forms = entry.forms.map(JsonAtlasCreatureVisualDefinition.fromRig)
        if(name === "silvano") for(const form of forms) this.register(form.textureKey,form)
        this.register(name, forms.length ? new ShapeshiftCreatureVisualDefinition(main, forms) : main)
    }

    static register(name: string, visual: CreatureVisualDefinition): void {
        this.registry.set(name, visual)
    }

    static get(name: string): CreatureVisualDefinition | undefined {
        return this.registry.get(name)
    }

    static preload(names: readonly string[], scene: Phaser.Scene): void {
        for (const name of names) {
            const visual = this.registry.get(name)
            if (!visual) {
                throw new Error(`Creature visual definition not found: ${name}`)
            }
            visual.preload(scene)
        }
    }
}
