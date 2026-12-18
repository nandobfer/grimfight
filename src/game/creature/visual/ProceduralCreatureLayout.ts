export type ProceduralCreatureAction = "idle" | "walking" | "attacking1" | "attacking2" | "casting"

export const proceduralCreatureDirections = ["up", "left", "down", "right"] as const

export const proceduralCreatureAnimations = [
    { key: "idle", frameCount: 2 },
    { key: "walking", frameCount: 9 },
    { key: "attacking1", frameCount: 8 },
    { key: "attacking2", frameCount: 6 },
    { key: "casting", frameCount: 7 },
] as const satisfies readonly { key: ProceduralCreatureAction; frameCount: number }[]

export const proceduralCreatureAttacking1ImpactFrame = 5
export const proceduralCreatureAttacking2ImpactFrame = 4
