# GRI-265 · Luna

As folhas `*-sheet-1x.png` e `*-sheet-4x.png` mostram as três formas exportadas pelo Creature Rig. `luna-portrait-sizes.png` mostra o retrato da Sacerdotisa nas escalas de uso.

## Medições isoladas

- `eclipse.json`: duas conjurações com regeneração em combate. Cada entrada registra mana no gatilho e após o gasto, perda de vida, número enviado ao HUD e total acumulado de instâncias distintas do corte. A arena de teste usa um substituto do Phaser.
- `replica.json`: tamanho em bytes e partes da mensagem contendo os projéteis de duas salvas sobrepostas. O teste serializa e reaplica o quadro sem abrir uma sessão de rede. A medição exclui o restante do estado da expedição.
- Para repetir, defina `LUNA_EVIDENCE` com um identificador novo e execute separadamente `pnpm exec vitest run __tests__/game-creatures/LunaCombat.test.ts` e `pnpm exec vitest run __tests__/game-adventure/AdventureLunaReplication.test.ts`.
- Ataques conferidos: Guerreira corpo a corpo, Caçadora com flecha física e Sacerdotisa com orbe Holy. As flechas da Aljava têm impacto Holy independente.
- Mutações detectadas e revertidas: ignorar a faixa confirmada, aceitar um inimigo adjacente, seguir o protegido antes da física e duplicar as flechas na retomada.

## Conferência pendente na prévia

1. Comprar Luna por clique e por arraste. Reservar, convocar e fundir cópias. Com a ficha aberta, trocar de faixa diretamente e por troca com outra unidade. Comparar silhuetas e barras em escala real, antes e depois da rodada.
2. Observar frente, perfil e costas na antecipação, impacto e recuperação. Conferir a ponta das lâminas, a corda do arco, o cajado e a linha dos pés.
3. Na frente, agrupar inimigos ao redor de Luna. Comparar o limite do Eclipse com os atingidos e acompanhar a esfera até esgotar a proteção.
4. No meio, ativar Arcanist. Conferir a ausência da barra de mana, o crescimento das salvas, a curva de cada flecha e o redirecionamento ao morrer o alvo. Verificar se os núcleos coincidem com os contatos mesmo com inimigos adjacentes.
5. Atrás, ferir aliados com vidas máximas diferentes. Conferir cura e escudo no mesmo destinatário. Comparar os sons em combate com Debug → Sons.
6. Na Aventura, alternar pela ficha C como heroína e companheira, inclusive ferida. Pausar e retomar durante uma salva. Em uma partida cooperativa, comparar postura, disparos, impactos e sons nas duas telas.

A aprovação visual e sonora depende da prévia renderizada.
