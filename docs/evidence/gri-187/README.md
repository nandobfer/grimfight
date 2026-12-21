# GRI-187 · Trono Infernal e Necrópole

Na prévia `/?preview=expedition`, selecione **Pequena**, andar inicial. A seed **415** do Trono Infernal mostra o Arquidemônio com Investida Infernal; **20** da Necrópole mostra o Lich com seus guardas. São exemplos reproduzíveis da rotação procedural. Para inspecionar o Necromante comum, use **42** na Necrópole.

## Percursos em Chromium

Os arquivos em `__tests__/game-adventure/` usam `PREVIEW_URL` apontando para `pnpm dev-nolog`, `ADVENTURE_SHOTS` para a pasta de saída e `A12=1` para selecionar os temas nos roteiros compartilhados. Execute com `pnpm exec node --test` e o caminho do roteiro. Em dupla, `LOCAL_SIGNAL=1` e `CHROMIUM_GUEST=1`: dois clientes locais, sem validar sinalização externa ou TURN. Os vídeos `-j2` mostram o convidado.

| Pasta | Roteiro e resultado |
| --- | --- |
| [grupo](grupo) e [equipe](equipe) | `AdventureA12Party.browser.test.cjs`: o piloto de Laherce partiu da entrada, chegou ao portão e venceu ambos os chefes em solo e em dupla. Usou Grupo completo e Equipamentos da prévia. Vida dos inimigos intacta no início dos combates. |
| [route](route) | `AdventureA11Route.browser.test.cjs`: sem esses reforços, o piloto morreu antes do portão nos dois temas; na Masmorra de referência (42) esgotou o tempo em exploração. As três tentativas falharam. Manter como registro da dificuldade e dos limites do piloto. |
| [solo](solo) e [dupla](dupla) | `AdventureA11.browser.test.cjs`: deslocamento, loja, baú, recrutamento, aviso de golpe, limpeza dos guardas do Lich, descida e retomada no segundo andar. Usa teleporte entre pontos de interesse e força a morte do chefe após o aviso. |
| [guards](guards) e [guards2](guards2) | `AdventureA12.browser.test.cjs`: invocação controlada, posição válida, equipe, teto, economia inalterada no abate, retomada solo e desaparecimento nos dois clientes ao morrer o mestre. Compra e venda com saldo preparado. |
| [resume](resume) | `AdventureA12Resume.browser.test.cjs`: salvar durante o aviso do especial, recarregar e comparar plano, golpe, espécie e IDs dos guardas antes de continuar a simulação. A captura vem após soltar a pausa. |
| [canvas](canvas) e [gl](gl) | `AdventureA12Visual.browser.test.cjs`: entrada ou ponte livre, renderizador, derrota induzida e nova partida no mesmo tema. Use `WEBGL=1` para a segunda pasta. |

## Tempo de quadro

Seed 42, Chromium headless em contêiner sem GPU dedicada, com gravação e processos concorrentes. Após descartar dez quadros, o roteiro mede sessenta intervalos de `requestAnimationFrame`. Cada célula mostra FPS médio e p95 do intervalo em ms.

| Tema | Canvas | WebGL por software |
| --- | ---: | ---: |
| Masmorra | 35,17 / 56,7 | 0,61 / 2819,7 |
| Trono Infernal | 23,37 / 88,1 | 2,05 / 724,1 |
| Necrópole | 27,41 / 70,3 | 1,51 / 981,9 |

Os dois temas ficaram abaixo da referência em Canvas. A meta de 60 FPS continua pendente de medição em hardware com aceleração gráfica e carga controlada.

## Integridade

- `DungeonThemes.test.ts`: mil seeds por tamanho e tema, além dos casos de controle. As novas plantas cobrem os três tamanhos e os temas anteriores continuam na regressão.
- Na raiz, `sha256sum --check docs/evidence/gri-187/arenas.sha256` confirma os atlas anteriores byte a byte. As novas normais em `public/assets/arenas/` são `infernal-throne-normal.png`, `infernal-throne-adventure-normal.png`, `necropolis-normal.png` e `necropolis-adventure-normal.png`.
- Vitest: 8.252 passaram, 68 ignorados e dez falhas na execução completa (oito por tempo limite e duas por números nos títulos da documentação). Após corrigir os títulos, `pnpm test FirePilotVisuals MonsterContracts TowerBossAbilities SystemContracts --testTimeout=30000 --maxWorkers=2` passou nos 234 testes dos quatro arquivos afetados. O limite padrão do projeto foi preservado.
- Verificados atlas de arenas, criaturas e FX, as 24 miniaturas no contêiner Playwright, inventário de assets, build e TypeScript. A máquina hospedeira carece de `libnspr4.so` para iniciar Chromium diretamente.
