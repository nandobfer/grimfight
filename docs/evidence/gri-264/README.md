# GRI-264 · Silvano, o Pastor Selvagem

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
