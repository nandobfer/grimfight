/**
 * Every texture visual a registered creature visual loads: itself, or for a shapeshifting creature
 * (`ShapeshiftCreatureVisualDefinition`, GRI-56) its main visual and each form's. Duck-typed, so it
 * also works on classes re-imported after `vi.resetModules()`.
 */
export function textureVisuals<T>(visual: T): unknown[] {
    if (visual && typeof visual === "object" && "main" in visual && "forms" in visual && Array.isArray(visual.forms)) {
        return [visual.main, ...visual.forms]
    }
    return [visual]
}
