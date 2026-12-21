# Recount (medidor de dano, cura e escudo)

## Features

### Contabilização síncrona
`DamageChart` (`src/game/tools/DamageChart.ts`) é o ponto de entrada do jogo: `Creature.takeDamage`, `heal` e `gainShield` chamam `plotDamage`/`plotHealing` para unidades do jogador e seus minions (o dano de minion é atribuído ao mestre, com o nome do minion na fonte, montado por `minionSourceName`: um personagem renomeado, como o clone da Titi, usa o nome exibido; os demais minions usam a chave com `_` trocado por espaço). A soma é feita na hora por `RecountLedger` (`src/game/tools/RecountLedger.ts`, sem Phaser): totais por unidade e por fonte, `total` sempre igual à soma das partes, e um contador de revisão por mudança. Plotar não cria arrays, snapshots nem eventos.

O ledger gera, sob demanda, um snapshot imutável (`RecountSnapshot`) com uma cópia de id, nome e nível da unidade. Linhas que não mudaram desde o snapshot anterior mantêm a mesma referência, o que permite memoização rasa na UI.

### Publicação em lotes
`RecountPublisher` (`src/game/tools/RecountPublisher.ts`, sem Phaser) entrega os snapshots aos consumidores:
- sem consumidores, as mudanças só ficam registradas: nada é agendado nem publicado;
- com consumidores, uma rajada de mudanças vira no máximo uma publicação por intervalo, medido em tempo real (não acelera com a velocidade de debug nem com o overtime);
- assinar (abrir o painel), `flush` (fim da luta) e `reset` publicam imediatamente; `reset` descarta o lote pendente;
- a cena chama `flush` na resolução diferida do round (depois que a ação letal e seus efeitos síncronos, como um escudo concedido após o golpe final, foram contabilizados) e `reset` só ao criar a cena e em `startRound`. O game over (reset de progresso, novo primeiro personagem) mantém a última luta até a próxima começar;
- um flush agendado só publica se ainda for o agendamento vigente, se houver consumidores e se a revisão mudou;
- `dispose` (em `disposeSceneBindings`) cancela o agendamento e remove todos os consumidores.

O publisher expõe `stats` (mudanças marcadas e publicações) para medição pelo console.

### Overlay React
`Recount.tsx` guarda só o botão de abrir/recolher e a aba selecionada (dano ou cura/escudo), que assim sobrevive a recolher e reabrir. O conteúdo (`RecountPanel.tsx`) é montado apenas com o painel aberto e lê o snapshot por `useSceneStore` (`src/ui/hooks/useSceneStore.ts`, `useSyncExternalStore`), que acompanha a troca de `DamageChart` em restart de cena via `game-ready`. Recolhido, não há assinatura nem render por acerto. Reabrir mostra o valor atual; o overlay nunca zera o medidor.

Não existem mais os eventos `damage-chart` e `healing-chart` no `EventBus`.
