export const arcaneMetrics = ["skill_grouped","skill_early","skill_early_blocked","skill_duplicate","skill_suppressed"] as const

/** A result is only eligible after the simulation or the host confirms its occurrence. */
export function executionKey(key:string,role:string) {
    return role==="signature" || (role==="result" && key!=="massCollapse" && key!=="fateBlast")
}
