# Kirido, o Espadachim Negro — GRI-272

## Revisão 3

- `AdventureKiridoMultiplayer.test.ts`: o convidado recebeu o saque, terminou a pose e recuperou a transição pelo mesmo ID, com a onda ainda ativa ou já encerrada. Eventos repetidos continuaram descartados.
- `KiridoCoop.browser.test.cjs`: a primeira sincronização recuperou o saque perdido no quadro 5. O teste avançou a animação do convidado até terminar antes de aplicar a segunda sincronização. A pose voltou no quadro 5, com uma única onda nas duas sincronizações e zero rolagens locais. A divergência foi simulada na replicação, sem queda física da conexão.
- `KiridoDualWield.test.ts`: com expiração um quadro antes do contato, a guarda pausou durante o impacto de Eclipse e retomou após a renderização. O teste conferiu conclusão, opacidade, retorno da mana e ausência do segundo dano. `Kirido.browser.test.cjs` (Torre) registrou os sete quadros da guarda, sem sobreposição nem golpes ocultos.
- Passaram 14 testes Vitest e os dois cenários de navegador.

## Revisão 2

- `KiridoDualWield.test.ts`: a postura expirou no quadro anterior ao impacto. Eclipse revelou o ator, acertou uma vez e Aurora pendente foi descartada. `Kirido.browser.test.cjs` (Torre) verifica a opacidade do ator ao receber cada dano de Kirido. Um corte pode encerrar a pose de transição antes do último quadro.
- `AdventureKiridoMultiplayer.test.ts` e `KiridoCoop.browser.test.cjs`: o teste de navegador simulou a perda do evento de saque na entrada da replicação, com o convidado sem receber combate até o retorno pelo caminho `sync`. A primeira sincronização completa trouxe o quadro 4. O convidado iniciou o saque nesse quadro e mostrou uma onda ao todo após duas sincronizações. Não houve desconexão física da rede. O teste unitário cobre também eventos atrasados e limpeza de gestos encerrados.
- `KiridoDefense.test.ts`: a investida da Garra acertou o sobrevivente e executou `onHit` sem aplicar veneno. O ataque básico de Lizwan continuou aplicando veneno no contato permitido e respeitando esquiva.
- 26 testes Vitest aprovados nesses três arquivos e em `KiridoFx.test.ts`.

## Revisão 1

- `KiridoDefense.test.ts` e `RodolfoCombatFlow.test.ts`: 15 testes aprovados. Com esquiva, Lizwan não criou efeito ou veneno e a vida permaneceu igual após dois segundos. A bolha e o orbe básicos foram descartados sem respingo. Os controles com aparar e com habilidades mantiveram um impacto visual.
- `KiridoCoop.browser.test.cjs`: dois cortes de Eclipse e um de Aurora no anfitrião, com exatamente dois e um rastros no convidado, inclusive com envio de snapshot completo. As rolagens ficaram no anfitrião (17 a 0).
- `KiridoFx.test.ts`: dois testes aprovados, incluindo restauração da opacidade em conclusão, substituição, morte e encerramento da cena.
- `Kirido.browser.test.cjs` (Torre, Canvas): nos sete quadros do saque e da guarda, o ator permaneceu transparente enquanto a pose estava visível. Recortes do canvas nos quadros 1, 4 e 7: [sacar](torre/kirido.png) e [guardar](torre/kirido_dual.png). Os números de combate cobrem parte da lâmina durante o saque. Para reproduzir, defina `KIRIDO_POSES` com o caminho da pasta de saída.

Os vídeos abaixo registram a implementação anterior à revisão.

## Reprodução

Inicie `pnpm dev-nolog --port 18272 --host 127.0.0.1`. Com Chromium e `playwright-core` disponíveis, use `PREVIEW_URL=http://127.0.0.1:18272` e execute os três arquivos separadamente com `pnpm exec node`. O primeiro aceita `CHROME` e `KIRIDO_VIDEO` (diretório de saída); os dois últimos usam `CHROME_PATH`. Para o cooperativo local, use `CHROMIUM_GUEST=1 LOCAL_SIGNAL=1` e, para gravar, `ADVENTURE_SHOTS`. Mantenha os diretórios de saída separados para preservar as gravações anteriores.

Os testes prolongam o duelo com vida adicional e completam a mana para observar a ativação. Na Torre e no cooperativo as rolagens são controladas para reproduzir as defesas. Os testes Vitest de Destiny exercitam a escolha dos dados separadamente.

## Capturas

- [Godric, Kirido e Kirido com Aurora](rig/comparison.png), da esquerda para a direita. As folhas completas em `rig/` mostram as quatro direções em 1× e 4×. [Retrato](rig/kirido-portrait-sizes.png).
- [Torre, Econômico](torre/tower.webm) · [quadros](torre/tower.png) · [registro](combate/tower.json). Swift com Vania, Guinsoo e Krakenslayer. Primeira postura de 1.548 a 6.565 ms, observada no fim de cada quadro. A flecha foi descartada com a mesma vida antes e depois (321,028). A segunda ativação terminou com morte provocada pelo teste. Também houve uma execução WebGL da Torre antes da inclusão da flecha e da morte.
- [Herói, Normal](aventura/adventure.webm) · [quadros](aventura/adventure.png) · [registro](combate/adventure.json). [Companheiro, Alto](aventura/npc.webm) · [quadros](aventura/npc.png) · [registro](combate/npc.json). Canvas, seed 42. `amount` indica o valor enviado à vítima, `lost` a perda de vida; `t` usa o relógio de combate em milissegundos.
- [Anfitrião](multiplayer/kirido.webm) e [convidado](multiplayer/kirido-j2.webm), seed 182. Compare [J1](multiplayer/kirido.png) e [J2](multiplayer/kirido-j2.png). Ambos exibiram as duas formas, desembainhar, esquiva, aparar duplo e os dois cortes. Foram 17 chamadas de rolagem no anfitrião e zero no convidado. O teste pediu também um snapshot completo.

## Retomada no mesmo andar

| Save | Tempo restante antes e depois (ms) | Contatos até o fim do ciclo |
|---|---:|---:|
| Antes de Eclipse | 5.000 | 2 |
| Entre as espadas | 4.573,35 | 1 |
| Depois de Aurora | 4.360,04 | 0 |

O teste de navegador recarrega a página e usa **Continuar sozinho** em cada ponto. Os tempos foram comparados sem arredondamento.

## Verificações

224 testes passaram nos 14 arquivos Vitest criados ou alterados, executados por caminho explícito sob `__tests__/`:

- `game-creatures/`: `KiridoCombat.test.ts`, `KiridoDefense.test.ts`, `KiridoDualWield.test.ts`, `KiridoCombatFlow.test.ts`, `KiridoRigAtlas.test.ts`, `PlayableCharacterContracts.test.ts`, `CharacterDisplayName.test.ts`.
- `game-adventure/`: `AdventureKirido.test.ts`, `AdventureKiridoResume.test.ts`, `AdventureKiridoMultiplayer.test.ts`, `AdventureA08Catalog.test.ts`, `AdventureA14Roster.test.ts`.
- `game-scene/KiridoTower.test.ts` e `game-fx/KiridoFx.test.ts`.

Também passaram três arquivos executados fora do escopo de validação permitido: `game-systems/ModifierResourceContracts.test.ts`, `game-traits/SinergizerIntegration.test.ts` e `game-adventure/AdventureHud.test.ts`.

Navegador: `game-creatures/Kirido.browser.test.cjs`, `game-adventure/KiridoResume.browser.test.cjs` e `game-adventure/KiridoCoop.browser.test.cjs`. Os cinco cenários passaram. `pnpm atlas:creatures --check`, `pnpm atlas:fx --check` e `pnpm check:assets` passaram (90 criaturas e formas, 207 FX, 61 itens).

Permanecem para o GitHub Actions a suíte completa, TypeScript, build e verificações globais. O snapshot completo não testa uma desconexão real. A prévia usou um save de tabuleiro e inclusão de companheiro pela formação; compra, fusão, troca de companheiro e todas as telas com portrait ainda precisam de conferência manual. A comparação visual final cabe ao dono.
