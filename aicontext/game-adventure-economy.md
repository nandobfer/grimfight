# Economia da expedição

`AdventureEconomy.takeFalls()` entrega à replicação os IDs materializados por recompensa. O recibo `exploration` dura até a aplicação do estado e não é republicado. `DungeonObject.onPlacement` sincroniza baú e quedas com o primeiro desenho visível. Destino e descarte da mochila mantêm apresentações próprias. `collectedGold` aceita também o rateio acumulado sem parcela inteira. A poção marca o paciente durante a cura síncrona para preservar `uncredited-heal` e suprimir o som genérico; o recibo anuncia o consumo. O recrutamento exige entrada de um novo serial na formação aceita.

`AdventureEconomy.run` resolve `Receipt.trade` junto com a operação, preservando `purchase` para a proposta de receita. `AdventureEconomyReplication` confere sequência local e revisão antes de publicar a carteira, consome o recibo e descarta pendências ao sincronizar, sair ou desconectar. A combinação em NPC exige a confirmação explícita; no herói o plano de transferência também pode resolver equipamento como combinação.

`AdventureEconomy.reward` aplica `chestBonus` ao materializar o ouro de baús comuns em plantas pequenas com mais humanos. O tesouro e os inimigos mantêm as rolagens próprias. Coletar, dividir e restaurar uma pilha existente preservam o valor materializado.

O anfitrião marca a origem de cada pilha. Somente moedas de monstros comuns e fortes usam `goldRemainder`: soma-se o saldo, divide-se entre as carteiras humanas atuais e reserva-se o resto. Se a parcela for zero, o recibo `pooled` confirma a coleta ao grupo. A expedição persiste o saldo entre andares e inicializa saves antigos com zero. Pilhas sem origem e baús conservam a divisão isolada; prêmios, vendas e passivas são independentes. [Amostras econômicas](../docs/evidence/gri-214/README.md).

`AdventureEconomy.destiny` registra a morte por Sorita e por vítima no andar. O prêmio de [Loaded Dice](game-adventure-heroes-a10.md) entra no chão ou na fila de devoluções e tem sorteio independente de loja, luvas e baús. O catálogo de transporte inclui os artefatos compartilhados.

`AdventureInventoryPresentation` mantém seleção por ID sobre `EconomyView`. Uma compra sobre ingrediente só propõe combinação quando chega o recibo da autoridade. Uma atualização integral descarta a confirmação e o gesto anteriores. O voo do sprite representa o resultado e não executa comandos. O debug continua em React; o recrutamento e os painéis econômicos pertencem à execução de `AdventureScene`.

`AdventureHealthPotion` é um consumível individual. O Comerciante vende uma unidade por vez pelo preço do equipamento completo. A oferta compartilhada permanece esgotada após a última compra até a descida. O saque adicional usa fluxo próprio por fonte. O serial `p` das poções é independente do `i` dos equipamentos para conservar os sorteios das luvas. A mochila permite reorganizar e consumir a poção, bloqueando venda, descarte, transferência, fusão e equipamento.

`drink` resolve o autor por padrão ou o aliado pelo ID atual na formação. A autoridade verifica a posse, aplica `heal` com base na vida máxima do alvo vivo e só então remove a cópia se a vida aumentou. O retrato alcança aliados distantes; o mapa usa as posições visíveis enquanto o ponteiro estiver capturado.

A [expedição](game-adventure-expedition.md) restaura a carteira por herói exclusivo e reserva os identificadores de itens dos ausentes. Antes da confirmação de descida, `AdventureEconomy.prize` credita o ouro de cada jogador e deixa uma única peça no chão por chefe. `AdventureLoot.king` sorteia a categoria pela chance de artefato de `AdventureEconomyBalance`; o restante da probabilidade é de item completo. Sem artefatos compatíveis, o prêmio é sempre um item completo. A escolha da peça usa a seed do andar e independe da passiva de Sorita, que pode gerar um prêmio adicional na mesma vitória.

`AdventureScene` cria `AdventureEconomyReplication` por tentativa. Solo e anfitrião mantêm `AdventureEconomy`. A autoridade registra apenas os membros originais de `DungeonEncounters` e consome cada fonte uma vez. O CR relativo ao esqueleto escolhe a faixa de recompensa. Todos os humanos ainda no grupo recebem a mesma quantia, inclusive mortos e vagas reservadas. A remoção definitiva descarta a carteira.

`AdventureLoot` deriva fluxos locais da configuração do andar e da identidade da fonte. O sorteio da loja, das luvas e de cada recompensa independe da ordem de exploração. `AdventureEconomyBalance` concentra capacidades, preços e distribuição. O grafo da planta define o caminho até a antessala e os desvios. O comerciante e os baús são interativos sem colisão. O estado econômico sobrevive à reconstrução visual e independe do término da animação.

Os baús comuns mantêm sua própria distribuição. O especial acrescenta ouro, componentes e um completo e pode ser aberto com a guarda viva. `gold-chance` decide a presença de moedas independentemente da quantidade, equipamento e poção. A fonte fica consumida mesmo quando vazia. A ausência de moedas preserva a sequência de IDs de equipamento. A retomada lê estoque, chão, fila, fontes e contadores da mesma gravação que as carteiras.

Cada `Copy` permanente tem chave e ID. Sua localização é uma única coleção: chão, mochila ou equipamentos. Soltar troca o identificador de coleta, preservando a cópia. Fusão consome os ingredientes e gera uma cópia nova. Venda remove a cópia sem alterar o estoque; comprar esgota a posição compartilhada. `AdventureInventory.transfer` adapta o planejamento e a aplicação de `ItemTransfer` para dados. A combinação explícita na mochila consulta o mesmo `ItemRegistry`.

## Rede e controles

`reward` coloca ouro e itens separadamente no chão do andar. `use` consome a pilha de ouro mesmo com mochila cheia e distribui as parcelas inteiras entre as carteiras humanas naquele instante. O aviso de parcela viaja na atualização da coleta e continua visível no menu local cooperativo, com os controles econômicos bloqueados. A confirmação de compra traz sequência, ID novo e eventual alvo da receita. Reconectar recupera chão e carteiras sem repetir avisos ou selecionar receitas antigas.

`adventure-item` envia intenções. A sessão verifica a tentativa e vincula a conexão ao autor. O anfitrião valida andar, sequência, vida, painel, objeto exato, alcance, obstáculos, posse e capacidade. O par participante/sequência identifica o pedido na tentativa; repetições recebem sincronização. O canal `control` leva `economy` e `economy-state`. O estado projetado contém carteira individual, temporários, mercado, chão, baús, revisão e atributos. `adventure-economy` alimenta a UI. Progresso de combate e cargas ficam na autoridade.

Entrar ou sair de um painel limpa a entrada e muda a época aceita pelo canal de movimento. O convidado descarta os passos previstos na troca de época e usa a posição oficial enquanto o painel está aberto ou aguarda confirmação. Os quadros normais e integrais replicam a escala dos heróis, incluindo o crescimento de Titan. `AdventureController` bloqueia mira e novas conjurações; o herói continua vulnerável. Na reconexão a sessão repõe o estado e neutraliza os comandos. A [ficha](game-adventure-items.md) compara atributos com dados do perfil sem alterar a unidade viva.

## Fronteira A07

`AdventureEconomy.carry()` exporta `AdventureEconomyCarryDTO` de `AdventureInventory.ts`. Serializar e reconstruir passando o DTO e os IDs do grupo ao construtor. `restore` valida versão, identidades, saldo, catálogo, capacidade e combinações de equipamento, recria objetos e reserva IDs. Vincular os equipamentos às novas unidades com `AdventureEquipment.sync`. Cada andar começa com mercado, chão, fontes, sequências e efeitos próprios. Não há gravação no navegador ou descida automática.
