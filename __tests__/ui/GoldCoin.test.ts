import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { BenchCopies } from '../../src/ui/CharacterSheet/BenchCopies'
import type { Game } from '../../src/game/scenes/Game'
import type { CharacterDto } from '../../src/game/creature/character/Character'
import { GoldCoin } from '../../src/ui/components/GoldCoin'
import { coin } from '../../src/game/ui/CounterAssets'
import { versionRuntimeAsset } from '../../src/game/creature/visual/runtimeAssetUrl'

vi.mock('../../src/game/tools/EventBus', () => ({ EventBus: { emit: vi.fn() } }))

it('renders the shared versioned coin and a full stepped turn beside the current balance', () => {
    const markup = renderToStaticMarkup(createElement(GoldCoin, { size: 20, quantity: 73 }))
    expect(markup).toContain(versionRuntimeAsset(`assets/${coin.path}`))
    expect(markup).toContain(`${coin.frames / coin.fps}s steps(${coin.frames}) infinite`)
    expect(markup).toContain('>73<')
    expect(markup).not.toContain('Preço:')
})

it('reads each tavern price as text with its gold unit and keeps the animation decorative', () => {
    const game = { playerTeam: { store: { getCost: (level: number) => level * 7 } } } as unknown as Game
    const copies = [{ id: 'a', level: 1 }, { id: 'b', level: 2 }] as CharacterDto[]
    const markup = renderToStaticMarkup(createElement(BenchCopies, { game, copies, selected: 'a' }))
    expect(markup).not.toMatch(/<h[1-6]\b|role="heading"/)
    expect(markup.match(/aria-hidden="true"/g)).toHaveLength(copies.length)
    const text = markup.replace(/<style[^>]*>.*?<\/style>|<[^>]+>/gs, '')
    expect(text).toContain('Preço: 7 de ouro')
    expect(text).toContain('Preço: 14 de ouro')
})
