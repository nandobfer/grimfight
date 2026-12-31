# GRI-264 · Silvano, o Pastor Selvagem

## Versão 2 · quadrúpedes e energia

![Comparação das silhuetas em tamanho de jogo](v2/comparacao.png)

De cima para baixo: urso anterior, transformação da Helyna na escala de jogo, Urso Guardião, lobo anterior e Lobo Predador. As peças anteriores vêm de `df4bf10a`. Colunas: frente, costas, esquerda, direita, caminhada e dois ataques.

| Dupla | Torre | Aventura | Encontro misto | Ciclos completos |
|---|---|---|---|---|
| Ursos | [Frente](v2/front.png) | [Exploração](v2/adv0.png) | [Kobolds](v2/field0.png) | [1×](v2/pastor_bear-sheet-1x.png) · [4×](v2/pastor_bear-sheet-4x.png) |
| Lobos | [Meio](v2/middle.png) | [Exploração](v2/adv1.png) | [Kobolds](v2/field1.png) | [1×](v2/pastor_wolf-sheet-1x.png) · [4×](v2/pastor_wolf-sheet-4x.png) |
| Corvos | [Atrás](v2/back.png) | [Exploração](v2/adv2.png) | [Kobolds](v2/field2.png) | [Torre em combate](v2/combat.png) |

Chromium, 900 × 800, seed 264 na Aventura. Para reproduzir a sobreposição, posicionei o trio junto ao primeiro grupo de kobolds após escolher a postura. [Retomada](v2/retomada.txt): após reabrir o andar e avançar um quadro, os corvos preservaram a diferença de energia entre os dois slots.

### Medição controlada

[Registro da execução](v2/energia.json). Para repetir, defina `SILVANO_EVIDENCE` com um identificador novo ao executar `pnpm exec vitest run __tests__/game-creatures/Silvano.test.ts`. O teste grava e relê o registro. Os tempos abaixo são em segundos de combate, com passos de 20 ms e sem fúrias.

| Equipamento | Velocidade | Energia/s | Consumos | Impactos | Exposição após cada impacto |
|---|---:|---:|---|---|---:|
| Nenhum | 1,0 | 22 | 2,52 e 7,08 | 2,94 e 7,42 | 1,06 |
| Arco herdado | 1,1 | 24,2 | 2,28 e 6,42 | 2,72 e 6,82 | 1,06 |

Cada consumo levou a barra de 100 a zero. Cada impacto retirou 90 de vida e gerou um número e um efeito independente. A replicação foi exercitada por serialização entre anfitrião e apresentação do convidado em teste isolado. `energy` é opcional no pacote de invocações para compatibilidade com mensagens anteriores.

Os testes detectaram a troca de cada quadrúpede pelo rig antigo, o deslocamento do pivô, a regeneração fixa, a duplicação de cada fúria, a permanência de uma réplica removida, a perda da guarda de congelamento e a saída antecipada da recuperação. Os dois atlas passaram por `--only` com `--check`. A avaliação artística fica para a prévia. As capturas abaixo registram as etapas anteriores.

## Como conferir

Na Torre, adquira Silvano na loja e mova o druida entre as faixas durante a preparação. Arraste cada fera para outra casa antes de trocar de faixa. As posições individuais devem permanecer. A dupla ocupa casas e o mestre ocupa uma vaga na contagem de personagens.

| Faixa | Dupla | Captura em Chromium |
| --- | --- | --- |
| Frente | Ursos Guardiões | [Frente](front.png) |
| Meio | Lobos Predadores | [Meio](middle.png) |
| Atrás | Corvos Agourentos | [Atrás](back.png) |

Para conferir a recusa, deixe apenas duas casas livres, sem fusão disponível. Arrastar a oferta deve preservar o ouro; comprar por clique deve usar a reserva quando houver vaga. Com duas cópias, equipe uma e mova a outra: cada vínculo deve preservar seus itens e posições. Repita com uma fusão e venda do sobrevivente. A reserva indivisível tem teste automatizado; falta conferir essa sequência completa pela interface.

## Execuções de 31/12/2026

As capturas usam cenas Phaser iniciadas no Chromium, com passos controlados do jogo. [Medições](chromium.json) por execução:

- `results2`: Torre, posição alterada por `Grid.snapCharacter`. Cada amostra contém estado, vida e mana do mestre, fase/energia/vida de cada corvo e vida dos inimigos. O primeiro corvo entrou em mergulho enquanto o segundo ainda sobrevoava. A rodada voltou a `idle` com ambos os inimigos derrotados. [Fim da rodada](combat.png).
- `advlog` e `npclog`: Aventura, seed 264, Covil dos Dragões. Troca pela ação de postura com Silvano [humano](advlog.png) e [companheiro de Helyna](npclog.png). As duas mudanças foram aceitas em cada cenário. As amostras registram postura, espécie, vida, coordenadas, recurso e atividade.
- `resumelog`: gravação com corvos, reinício da cena com o checkpoint e [retomada](resumelog.png). As energias passaram de 52,33 e 7,33 para 52,70 e 7,70 após o avanço da simulação. A nova gravação foi aceita. Sem exceções de página nessas execuções.

## Cobertura e materiais

Vitest: 131 testes aprovados nos 11 arquivos selecionados (`Silvano`, `BoardPlacement`, `HelynaForms`, `PlayerTeamBenchFlows`, `AdventureA10Catalog`, `AdventureA14Roster`, `AdventureHeroCatalog`, `AdventureA10Multiplayer`, `AdventureCompanionEquipment`, `AdventureFloorState` e `SilvanoAudio`).

`Silvano.test.ts` cobre as três espécies, impactos, seleção e dano nos corvos expostos, vitória e derrota sem o mestre, dois ciclos de Chamado, Luto, retenção de mana, reposição fora de combate e composição Druid/Feral. Rabadon manteve réplicas distintas no recálculo; somente o lobo atacante acumulou Guinsoo. As mutações de espécie, imunidade, retenção de mana, identidade das réplicas e impacto do rasante fizeram os respectivos testes falharem. Foram revertidas.

Os rigs de `silvano`, `pastor_bear`, `pastor_wolf` e `pastor_raven` incluem o retrato do mestre. FX: `nature-bolt`, `pack-call`, `pack-fury`, `wild-grief`, `raven-dive`, além de Patada e Rake compartilhados com Helyna. Áudio: `alcateia-264`, dez eventos com três variantes sintéticas por evento. Conferências dos geradores de criaturas, FX e áudio concluídas.

Ficam para o GitHub Actions a suíte completa e o TypeScript. Pendentes de conferência manual: arte e mixagem, cooperação em dois navegadores, descida de andar e retomada durante o mergulho. A replicação da troca de textura foi exercitada em teste com o receptor de quadros.

## Revisão 1

`pnpm exec vitest run __tests__/game-creatures/Silvano.test.ts`: 19 testes passaram. Com o código de produção do commit `9a1179bc`, falharam exatamente os cinco casos adicionados:

- Compra por clique com as 15 casas ocupadas: o doador temporário fica sem casa até a fusão encadeada terminar. O trio de nível 3 alheio à fusão mantém as posições e a Rabadon.
- Retomada das invocações pela serialização de `summonState` e leitura de `restoreSummon`: só o segundo lobo ainda recebe escudo da Bloodthirster.
- Substituição de Helyna na composição: os dois ursos perdem a reação de Feral ao dano.
- Perseguição pelo controlador da Aventura: o mesmo lobo acelera sob Luto, desacelera com teia e para com raiz.
- Voo após a morte do mestre: o corvo circula, mergulha, causa dano e volta à proteção somente depois da subida.

[Recortes em tamanho real na Torre, Chromium](voo-r1.png): circulação, engajamento, mergulho, recuperação, subida e nova circulação. O registro de animação mostrou `walking`, `walking`, `attacking1`, `attacking1`, `casting` e `walking`, respectivamente. Há sobreposição de barras e números durante o contato. O voo usa o relógio de combate e continua independente dos quadros do rig.

A regra de derrota da Aventura segue a decisão D10: sem humano ativo ou reanimação pendente, as feras não prolongam a expedição.

## Revisão 2

F7 — `pnpm exec vitest run __tests__/game-creatures/Silvano.test.ts`: 20 testes passaram. Antes da correção, o primeiro corvo ainda estava a 861 unidades de Silvano após nove segundos simulados no corredor em L. O teste confirma que há uma rota, embora a parede bloqueie o segmento direto. A cada passo, verifica a passagem do corpo inteiro e o limite de deslocamento pelo tempo de combate. Nos três segundos finais, ambos permanecem a menos de uma casa do mestre e passam pelos dois lados dele.

## Versão 3 — continuidade do Rasante Dilacerante

Sequência na Torre em Chromium, com posicionamento controlado e regeneração normal: [mergulho](rasante-dive.png), [mudança de direção após a morte da presa](rasante-redirect.png), [chegada à segunda presa](rasante-recover.png). A segunda presa manteve a vida durante a curva. O corvo passou de `dive` a `recover` ao chegar em (540, 300).

[Medições do combate controlado](rasantes.json): `SILVANO_REDIRECT` identifica a execução de `__tests__/game-creatures/Silvano.test.ts`. Cada entrada com `moment` registra a fase da perda, o par de energia antes/depois do gasto, energia na troca, coordenadas das presas, dano, número exibido e efeitos novos. Os contadores de conjuração e áudio são cumulativos por cenário. `path` registra as trocas sucessivas (presa x/y, corvo x/y, energia); `slots` mostra a ordem dos impactos dos corvos e `corner` o desvio pela passagem na Aventura.
