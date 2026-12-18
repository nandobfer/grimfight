export type Category = "component" | "completed" | "artifact"
export interface Part {
    svg: string
    x?: number
    y?: number
    angle?: number
    scale?: number
}
export interface ItemRig {
    category: Category
    parts: readonly Part[] // back to front, in 100-unit art space
}
