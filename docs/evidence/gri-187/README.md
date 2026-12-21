# GRI-187 · Trono Infernal e Necrópole

Na prévia `/?preview=expedition`, selecione **Pequena**, andar inicial. A seed **415** do Trono Infernal mostra o Arquidemônio com Investida Infernal; **20** da Necrópole mostra o Lich com seus guardas. São exemplos reproduzíveis da rotação procedural. Para inspecionar o Necromante comum, use **42** na Necrópole.

## Percursos em Chromium

Os arquivos em `__tests__/game-adventure/` usam `PREVIEW_URL` apontando para `pnpm dev-nolog`, `ADVENTURE_SHOTS` para a pasta de saída e `A12=1` para selecionar os temas nos roteiros compartilhados. Execute com `pnpm exec node --test` e o caminho do roteiro. Em dupla, `LOCAL_SIGNAL=1` e `CHROMIUM_GUEST=1`: dois clientes locais, sem validar sinalização externa ou TURN. Os vídeos `-j2` mostram o convidado.

### Expedição contínua · revisão 1

`AdventureA12Journey.browser.test.cjs` usa a planta para orientar o movimento por teclado e a mira pelo ponteiro. Dracula parte da entrada, luta, recolhe o ouro, abre o baú, vende o componente e compra a primeira oferta. Na antessala recruta o candidato e chama o grupo. O roteiro exige vitória em combate, registro da recompensa `king`, descida pela escada, recarga da página e retomada no mesmo tema, com o recrutado ativo e o número esperado de humanos no segundo andar. Em dupla, Frank guarda a entrada até a convocação; os dois votam, lutam, confirmam a descida e voltam a se reunir. A sinalização é local. Nenhum botão de reforço da prévia, teleporte, alteração de saldo ou de vida é usado nesse roteiro.

| Masmorra pequena | Grupo | Seed | Vídeos contínuos | Retomada no andar 2 |
| --- | --- | --- | --- | --- |
| Trono Infernal · Arquidemônio | Solo | 76 | [Dracula](viagem/76.webm) | [J1](viagem/76-retomada-0.png) |
| Trono Infernal · Arquidemônio | Dupla | 76 | [Dracula](viagem2/76.webm) · [Frank](viagem2/76-j2.webm) | [J1](viagem2/76-retomada-0.png) · [J2](viagem2/76-retomada-1.png) |
| Necrópole · Lich | Solo | 47279 | [Dracula](cripta/47279.webm) | [J1](cripta/47279-retomada-0.png) |
| Necrópole · Lich | Dupla | 2071 | [Dracula](cripta2/2071.webm) · [Frank](cripta2/2071-j2.webm) | [J1](cripta2/2071-retomada-0.png) · [J2](cripta2/2071-retomada-1.png) |

O piloto venceu o Lich solo com a rotação da seed 47279. Na 2071, tanto Dracula quanto Frank caíram em tentativas individuais. Os vídeos registram partidas concluídas; a vitória depende da composição, das esquivas e do tempo dos comandos.

### Diagnósticos isolados e tentativas anteriores

| Pasta | Roteiro e resultado |
| --- | --- |
| [grupo](grupo) e [equipe](equipe) | `AdventureA12Party.browser.test.cjs`: o piloto de Laherce partiu da entrada, chegou ao portão e venceu ambos os chefes em solo e em dupla. Usou Grupo completo e Equipamentos da prévia. Vida dos inimigos intacta no início dos combates. |
| [route](route) | `AdventureA11Route.browser.test.cjs`: sem esses reforços, o piloto morreu antes do portão nos dois temas; na Masmorra de referência (42) esgotou o tempo em exploração. As três tentativas falharam. Manter como registro da dificuldade e dos limites do piloto. |
| [solo](solo) e [dupla](dupla) | `AdventureA11.browser.test.cjs`: deslocamento, loja, baú, recrutamento, aviso de golpe, limpeza dos guardas do Lich, descida e retomada no segundo andar. Usa teleporte entre pontos de interesse e força a morte do chefe após o aviso. |
| [guards](guards) e [guards2](guards2) | `AdventureA12.browser.test.cjs`: posiciona Maximus perto do Necromante, congela os outros inimigos e aguarda a primeira conjuração por mana. Usa chamadas diretas nas tentativas seguintes para testar os limites. Confere posição, equipe, economia inalterada no abate, retomada solo e desaparecimento nos dois clientes ao morrer o mestre. Os testes separados de compra e venda usam saldo preparado. |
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
