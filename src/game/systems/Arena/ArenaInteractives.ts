export const roles = ["shop", "tavern", "chest"] as const
export type Role = (typeof roles)[number]
export const phases = 6
function piece(role: Role, size: number, accent: string) {
    const sequence = (state: string) => Array.from({ length: phases }, (_, i) => `${role}-${state}${i}`)
    return {
        base: `${role}-base`,
        size,
        pivot: { x: size / 2, y: size / 2 },
        accent,
        idle: sequence(role === "chest" ? "active" : "idle"),
        active: sequence("active"),
    }
}
export function interactives(accent: string) {
    return {
        shop: { ...piece("shop", 96, accent), labelY: 9 },
        tavern: { ...piece("tavern", 96, accent), labelY: 9 },
        chest: { ...piece("chest", 74, accent), mouth: { x: 37, y: 40 }, badge: { x: 58, y: 61 } },
    }
}
export type ArenaInteractives = ReturnType<typeof interactives>

export function validateInteractives(id: string, set: ArenaInteractives, has: (frame: string, size: number) => boolean) {
    for (const role of roles) {
        const p = set?.[role]
        const fail = (key: string): never => {
            throw Error(`Peça inválida em ${id}: ${role}/${key}`)
        }
        if (!p || p.size !== (role === "chest" ? 74 : 96) || p.pivot?.x !== p.size / 2 || p.pivot?.y !== p.size / 2) fail("base/pivô")
        const inside = (v: number) => Number.isFinite(v) && v >= 0 && v < p.size
        if (role === "chest") {
            for (const key of ["badge", "mouth"] as const) {
                const point = set.chest[key]
                if (!inside(point?.x) || !inside(point?.y)) fail(key)
            }
        } else if (!inside(set[role].labelY)) fail("labelY")
        if (p.base !== `${role}-base` || !has(p.base, p.size)) fail(p.base)
        for (const state of ["idle", "active"] as const) {
            if (p[state]?.length !== phases) fail(state)
            for (let i = 0; i < phases; i++) {
                const frame = `${role}-${role === "chest" ? "active" : state}${i}`
                if (p[state][i] !== frame || !has(frame, p.size)) fail(frame)
            }
        }
    }
}
