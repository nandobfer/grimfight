import type { ArenaTheme } from '../ArenaTheme'
import { interactives } from '../ArenaInteractives.ts'

const pieces = interactives('#ffb447')
export const dragonsLair = {
    id: 'dragons-lair', label: 'Covil do Dragão', stones: 20,
    crown: 'dragonSkull', column: 'ribFormation', garland: 'fangArch',
    riverBed: 'treasureBed', river: 'treasureGleam', riverGlow: '#ffb43920',
    interactives: {
        shop: { ...pieces.shop, labelY: 8 },
        tavern: { ...pieces.tavern, labelY: 8 },
        chest: { ...pieces.chest, mouth: { x: 37, y: 38 }, badge: { x: 61, y: 65 } },
    },
} as const satisfies ArenaTheme
