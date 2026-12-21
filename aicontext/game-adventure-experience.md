# Experiência na Aventura

Com a [densidade da GRI-214](../docs/evidence/gri-214/README.md), `AdventureExperience.prepare` reparte o mesmo orçamento entre mais fontes. A formação afeta os atributos dos inimigos, preservando o crédito coletivo, o peso por CR, os guardas e a recompensa separada do chefe. Na retomada valem os encontros materializados.

`AdventureExperience` mantém nível, saldo parcial, total e referências de ingresso por serial. `AdventureScene` registra os encontros gerados e `prepare` reparte o orçamento do andar com pesos por CR e arredondamento cumulativo. O rei tem uma fonte própria. Só a autoridade prepara as fontes. Consumir uma delas é definitivo naquela tentativa. A população e a ordem de geração determinam os créditos sem sorteios adicionais.

`AdventureParty` agrupa as mortes confirmadas até o fim do quadro para concluir os gatilhos do abate. Ao mudar o nível, redefine o perfil por `setAdventureLevel`, recompõe modificadores dos participantes afetados e atualiza a visão da formação e o estado confiável da economia. O nível do companheiro segue `companionLevel`; o histórico por serial só informa a ficha. A composição e o nível dos aliados não dividem a recompensa.

`Save.experience` e `Recruit.earned` viajam na escrita única da escada. `entryProgress` recupera o nível legado na ausência do campo. `AdventureRoster.consume` usa exclusivamente o checkpoint confirmado. Reiniciar o andar recria tanto os monstros quanto os créditos disponíveis. Não persistir avisos transitórios.
