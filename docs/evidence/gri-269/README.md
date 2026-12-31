# GRI-269 · Cássio, o Devoto Velado

> “Que a luz tenha piedade de sua alma. Eu não terei.”

## Conferência na prévia

1. Na Torre Infinita, abra o menu de debug e expanda **Rodolfo — Fate Sorcery / Cássio — Últimos Ritos**. Escolha **Cássio: Últimos Ritos**. A besta dispara contra o adversário próximo. A cruz pequena indica a vítima mais ferida em proporção à vida máxima.
2. Escolha **Cássio: troca de vítima**. A vítima marcada cai durante o sumiço. Confira o golpe na sobrevivente mais ferida, a cruz, os fragmentos e o retorno. Cássio é o único herói em campo.
3. Em `/?preview=a09`, escolha Cássio na Aventura. Aproxime-se de um grupo e compare o retorno em área aberta e junto a uma porta. Depois do golpe, mire manualmente em outro inimigo. Repita recrutando Cássio e entrando como convidado.

## Evidência automática

Com a prévia local em execução, rode `PREVIEW_URL=http://127.0.0.1:18269 RITES_DIR=docs/evidence/gri-269 pnpm exec node --test __tests__/game-adventure/AdventureCassio.browser.test.cjs` com Chromium disponível para Playwright. `CHROME_PATH` pode indicar o executável. O cenário de Aventura usa sinalização local e aumenta a vida dos adversários para que sobrevivam a dois ciclos naturais de mana.

| Cenário | O que conferir |
| --- | --- |
| [Torre](tower.json) | IDs diferentes na marca e no golpe. Retorno a (384, 460). Corpo do virote de 4 px de diâmetro. Em 128 quadros do atlas, base do corpo a 16 px do pivô, offset vertical zero e profundidade 3 na fileira medida. |
| [Solo](solo-host.json) | [Marca e sumiço](solo-hidden.png) · [Golpe](solo-exposed.png). Cássio permanece ativo. Cada conjuração registra mana, perda de vida e número de dano no quadro do impacto. |
| [Anfitrião](coop-host.json) e [convidado](coop-guest.json) | [Sumiço](coop-hidden.png) · [Golpe](coop-exposed.png). Cássio é controlado pelo convidado. Compare sequência, índice da vítima e valor dos eventos. As imagens são da tela do anfitrião. |

As amostras de fase vêm do primeiro `postupdate` observado após a transição. O tempo exato é verificado pelo relógio controlado em `CassioLastRites.test.ts`. O teste de navegador percorre os quadros na mesma posição da Torre; a sobreposição em formação mista e o aceite artístico em movimento ficam para conferência na prévia.

## Verificações

- Atlas de criaturas e efeitos conferidos pelos exportadores com `--check`.
- 50 testes em 13 arquivos Vitest. As mutações temporárias de imunidade, impacto duplicado, atraso do golpe, vínculo do virote e sincronização da marca falharam individualmente e foram revertidas.
- O teste de persistência restaura cada fase e o virote por ID. A execução cooperativa usa dois clientes conectados durante a luta. Reconexão no meio do golpe e descida de andar durante a execução não foram reproduzidas no navegador.
