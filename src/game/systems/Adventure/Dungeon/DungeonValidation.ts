// A cycle at the end of a dead-end branch doesn't give a second route to the gate.
// Remove each link on one shortest path in turn. At least one detour must survive.
export function hasDetour(neighbors: readonly number[][], start: number, goal: number) {
    function visit(skipA = -1, skipB = -1) {
        const parent = new Int32Array(neighbors.length).fill(-1)
        parent[start] = start
        const queue = [start]
        for (const a of queue) {
            if (a === goal) break
            for (const b of neighbors[a]) {
                if (parent[b] !== -1 || (a === skipA && b === skipB) || (a === skipB && b === skipA)) continue
                parent[b] = a
                queue.push(b)
            }
        }
        return parent
    }
    const route = visit()
    if (route[goal] === -1) return false
    for (let node = goal; node !== start; node = route[node]) if (visit(node, route[node])[goal] !== -1) return true
    return false
}
