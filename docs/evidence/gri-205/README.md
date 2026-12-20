# GRI-205 · Rei Esqueleto

Na prévia `/?preview=expedition`, abra **Jogar → Aventura**, escolha **Maximus**, seed `42`, inicie e clique em **Grupo completo → Antessala**. Pressione **E** e confirme **Enfrentar**. Observe o estado **Esquivando** e a retomada do combate na lista do grupo. Para o andar avançado, clique em **10** antes de preencher o grupo. Para testar com itens, use **Equipamentos** antes da antessala.

## Comparação de dano

Cada célula compara **antes → depois**, em pontos de dano e percentual da vida máxima. Mesma armadura nos dois casos, rolagem central, sem crítico, equipamentos, cura ou escudo. Percentuais arredondados a uma casa após calcular o dano. Os valores sem armadura vêm do ensaio de `AdventureBossCombat.test.ts`. Para Colossi, aplicamos a mesma redução às duas rolagens e conferimos a vida máxima e o dano novo de Maximus em `Solo.json` e `Andar10.json`.

### Andar 1 · humanos no nível 2, NPCs no nível 1

| Perfil | Vida máxima | Armadura | Golpe real | Decreto do Rei | Sepultura profana | Execução real |
|---|---:|---:|---:|---:|---:|---:|
| Maximus | 637,5 | 10 | 31,5 (4,9%) → 75,6 (11,9%) | 49,5 (7,8%) → 99 (15,5%) | 49,5 (7,8%) → 118,8 (18,6%) | 49,5 (7,8%) → 108,9 (17,1%) |
| Laherce | 300 | 0 | 35 (11,7%) → 84 (28,0%) | 55 (18,3%) → 110 (36,7%) | 55 (18,3%) → 132 (44,0%) | 55 (18,3%) → 121 (40,3%) |
| Arthas | 475 | 0 | 35 (7,4%) → 84 (17,7%) | 55 (11,6%) → 110 (23,2%) | 55 (11,6%) → 132 (27,8%) | 55 (11,6%) → 121 (25,5%) |
| Vania | 200 | 0 | 35 (17,5%) → 84 (42,0%) | 55 (27,5%) → 110 (55,0%) | 55 (27,5%) → 132 (66,0%) | 55 (27,5%) → 121 (60,5%) |
| Maximus + Colossi | 733,125 | 25 | 26,25 (3,6%) → 63 (8,6%) | 41,25 (5,6%) → 82,5 (11,3%) | 41,25 (5,6%) → 99 (13,5%) | 41,25 (5,6%) → 90,75 (12,4%) |
| Grok + Colossi | 632,5 | 25 | 26,25 (4,2%) → 63 (10,0%) | 41,25 (6,5%) → 82,5 (13,0%) | 41,25 (6,5%) → 99 (15,7%) | 41,25 (6,5%) → 90,75 (14,3%) |

### Andar 10 · humanos no nível 11, NPCs no nível 10

| Perfil | Vida máxima | Armadura | Golpe real | Decreto do Rei | Sepultura profana | Execução real |
|---|---:|---:|---:|---:|---:|---:|
| Maximus | 1096,5 | 10 | 59,85 (5,5%) → 143,64 (13,1%) | 94,05 (8,6%) → 188,1 (17,2%) | 94,05 (8,6%) → 225,72 (20,6%) | 94,05 (8,6%) → 206,91 (18,9%) |
| Laherce | 516 | 0 | 66,5 (12,9%) → 159,6 (30,9%) | 104,5 (20,3%) → 209 (40,5%) | 104,5 (20,3%) → 250,8 (48,6%) | 104,5 (20,3%) → 229,9 (44,6%) |
| Arthas | 1168,5 | 0 | 66,5 (5,7%) → 159,6 (13,7%) | 104,5 (8,9%) → 209 (17,9%) | 104,5 (8,9%) → 250,8 (21,5%) | 104,5 (8,9%) → 229,9 (19,7%) |
| Vania | 492 | 0 | 66,5 (13,5%) → 159,6 (32,4%) | 104,5 (21,2%) → 209 (42,5%) | 104,5 (21,2%) → 250,8 (51,0%) | 104,5 (21,2%) → 229,9 (46,7%) |
| Maximus + Colossi | 1260,975 | 25 | 49,875 (4,0%) → 119,7 (9,5%) | 78,375 (6,2%) → 156,75 (12,4%) | 78,375 (6,2%) → 188,1 (14,9%) | 78,375 (6,2%) → 172,425 (13,7%) |
| Grok + Colossi | 1555,95 | 25 | 49,875 (3,2%) → 119,7 (7,7%) | 78,375 (5,0%) → 156,75 (10,1%) | 78,375 (5,0%) → 188,1 (12,1%) | 78,375 (5,0%) → 172,425 (11,1%) |

Na ordem das colunas, os golpes usam 240% AD, 200% AP, 240% AP e 220% AP. O primeiro aviso passou de 600 para 850 ms; os demais mantêm 1100, 1500 e 950 ms.

Sem Colossi, a sequência em Maximus passa de 180 para 402,3 no primeiro andar e de 342 para 764,37 no décimo. O teto bruto após crítico é 180 e 342 respectivamente. As comparações restauram a vida entre golpes. Não representam a duração de uma luta.

## Evidência no navegador

| Partida | Vídeo e dados | Resultado |
|---|---|---|
| Solo · seed 42 | [Vídeo](Solo.webm) · [Medições](Solo.json) | Arthas escapou dos quatro formatos e pela lateral junto à parede. Maximus parado recebeu os quatro impactos. Com movimento manual, evitou todos na fase enfurecida. |
| Cooperativo · seed 182 | [Anfitrião](Coop.webm) · [Convidado](Coop-j2.webm) · [Medições](Coop.json) | Chromium e Firefox, WebRTC com sinalização local. O convidado recebeu os quatro avisos e o encerramento de cada um. A vida do anfitrião e a de Arthas coincidiram nos dois clientes após os impactos. As gravações começam na abertura de cada navegador; use o nome do golpe para alinhar as cenas. |
| Andar 10 · seed 42 | [Vídeo](Andar10.webm) · [Medições](Andar10.json) | Os quatro valores com Colossi conferem com a tabela. |

Nos 17 impactos registrados na simulação, o roteiro leu as duas camadas visíveis do número arredondado e verificou partículas novas na posição da vítima no evento de dano. Nos sete quadros de aviso, contou de 406 a 3.210 pixels da borda na região da arena. Para preservar o quadro em renderização lenta, a captura solo suspende o laço do navegador após o desenho e o retoma logo após a captura. A simulação continua pelo relógio de combate.

No cooperativo, o roteiro mantém Arthas (`npc:1`) parado durante a sincronização inicial e após o impacto para isolar a esquiva da retomada do combate. O convidado exibiu **Esquivando** nos quatro avisos. Os deslocamentos foram de 59,7, 64,6, 83,6 e 52,7 px, na ordem da tabela. A diferença final entre clientes foi de 0 px em todos os casos (tolerância de 9 px, equivalente a uma atualização de rede a 180 px/s). Na repetição da Sepultura com Arthas congelado, ele ficou imóvel e passou de 475 para 343 de vida nos dois clientes. `guest.hits` registra os seis impactos no convidado: o roteiro verifica as duas camadas do número novo na vítima e sua visibilidade na câmera após a renderização. As partículas são verificadas no anfitrião.

- [Golpe real](0-stay.png) · [Decreto do Rei](1-stay.png) · [Sepultura profana](2-stay.png) · [Execução real](3-stay.png)
- [Parede](0-wall.png) · [Impacto de 63 no humano](impacto.png) · [Círculos sobrepostos com Arthas congelado](2-ice.png) · [Instante anterior ao cancelamento](1-cancel.png)

Arthas congelado permaneceu em (4177, 1186) e perdeu 132 de vida uma única vez. O cancelamento do cone por congelamento do chefe não produziu dano. No ensaio de progressão com equipamentos, Maximus, Laherce e Megumin completaram dois andares em solo e retomaram o terceiro com os cinco companheiros e 60 de ouro. O teste também confere as chaves da Torre antes e depois.

## Reprodução automatizada

Com os navegadores Playwright disponíveis e a prévia Vite em execução:

```sh
pnpm dev-nolog --host 127.0.0.1 --port 19205 --strictPort
```

Em outro terminal:

```sh
export PREVIEW_URL=http://127.0.0.1:19205 LOCAL_SIGNAL=1
WIDTH=1024 HEIGHT=640 ADVENTURE_SHOTS=docs/evidence/gri-205 pnpm exec node --test __tests__/game-adventure/expeditionEvasion.cjs
pnpm exec node __tests__/game-adventure/expeditionPixels.cjs
pnpm exec node --test --test-name-pattern='Maximus|Laherce|Megumin' __tests__/game-adventure/expeditionBrowser.cjs
CHROMIUM_GUEST=1 pnpm exec node --test --test-name-pattern=Coop __tests__/game-adventure/expeditionBrowser.cjs
```

`LOCAL_SIGNAL=1` troca as descrições de sessão localmente. Os dados do jogo trafegam pelos canais WebRTC. Soketi e TURN externos ficam fora deste ensaio. Para o teste mais longo de progressão cooperativa, o Firefox excedeu o prazo de entrada. Repetimos com `CHROMIUM_GUEST=1` (dois processos Chromium independentes). O grupo de dois humanos e quatro NPCs chegou ao terceiro andar com 60 de ouro, retomou a partida e reanimou o anfitrião. A gravação dos quatro golpes usou Chromium e Firefox.

`expeditionEvasion.cjs` prepara posições, sequência, vida, congelamento e rolagem. O relógio da cena, a física, as decisões e o dano rodam no jogo. O humano fica parado em `stay` e usa **S** em `dodge`, na fase enfurecida. O vídeo solo reúne as duas sequências, a parede (`wall`), os círculos sobrepostos com Arthas congelado (`ice`) e o cancelamento por congelamento do chefe (`cancel`). Os arquivos PNG mostram o aviso antes do impacto. `expeditionPixels.cjs` conta pixels da borda laranja no recorte da arena.

Nos JSON, `start` e `end` usam milissegundos de combate. `frames` contém tempo, preparação restante, X, Y e estado do primeiro Arthas. `before` e `after` registram posição, velocidade, vida, escudo e pertencimento à área. `hits` registra os impactos. Os intervalos observados podem exceder a duração nominal pelo passo em que se esgotou a preparação.

`AdventureStrike.test.ts` cobre `hit`, `clearance`, `crosses` e `exits`. `AdventureCompanionEvasion.test.ts` cobre navegação, margem e reutilização. Mutações via transformação temporária do Vitest fizeram falhar os casos correspondentes ao abrir a borda, ignorar paredes, retirar a prioridade da fuga, repetir a vítima e remover o teto crítico. A transformação não integra o jogo.

Medição local em Node com módulos Vite: cinco chamadas de `escapeRoute` por amostra, seis círculos sobrepostos em uma sala aberta, 50 amostras de aquecimento e 500 medidas. Mediana de 0,17 ms e percentil 95 de 1,34 ms por grupo de cinco rotas. A medição cobre o planejamento inicial sem renderização. O teste de corredor verifica que a reutilização da rota direta dispensa novas buscas no mapa.
