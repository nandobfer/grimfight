type Member = { name: string; items?: Iterable<{ grantedTrait?: string }> }

export function belongsTo(member: Member, trait: string, natural: readonly string[]): boolean {
    if (natural.includes(member.name)) return true
    if (member.items) for (const item of member.items) if (item.grantedTrait === trait) return true
    return false
}

export function grantedTraits(members: readonly Member[]): Set<string> {
    const names = new Set<string>()
    for (const member of members) {
        if (member.items) for (const item of member.items) if (item.grantedTrait) names.add(item.grantedTrait)
    }
    return names
}
