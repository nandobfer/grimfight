// Instrumented A01 fixtures move combatants to an isolated room. Move their
// territory with them, otherwise the return behaviour correctly leaves the room.
module.exports = () => {
    const all = s.enemyTeam.getChildren()
    const skeleton = all.find((u) => u.name === "skeleton"),
        archer = all.find((u) => u.name === "skeleton_archer")
    if (!skeleton || !archer) throw Error("Missing melee or ranged encounter")
    window.foes = [skeleton, ...all.filter((u) => u !== archer && u !== skeleton), archer]
    for (const u of all) {
        const teleport = u.teleportTo.bind(u)
        u.teleportTo = (x, y) => {
            const ctrl = u.control
            ctrl.spawn.origin = { x, y }
            ctrl.spawn.patrol = [{ x, y }]
            ctrl.patrol = undefined
            ctrl.behavior.state = "patrol"
            ctrl.invalidate()
            return teleport(x, y)
        }
    }
}
