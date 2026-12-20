import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { GoldCoin } from '../../src/ui/components/GoldCoin'
import { coin } from '../../src/game/ui/CounterAssets'
import { versionRuntimeAsset } from '../../src/game/creature/visual/runtimeAssetUrl'

it('renders the shared versioned coin and a full stepped turn beside the current balance', () => {
    const markup = renderToStaticMarkup(createElement(GoldCoin, { size: 20, quantity: 73 }))
    expect(markup).toContain(versionRuntimeAsset(`assets/${coin.path}`))
    expect(markup).toContain(`${coin.frames / coin.fps}s steps(${coin.frames}) infinite`)
    expect(markup).toContain('>73<')
})
