# Save da versão 1.13.2 (fixture sintética)

Montada a partir dos formatos gravados pelo código da 1.13.2 (commit `6d4124e`), sem um save real:

- `progress.json`: `GameProgressDto` com `version: "v1.1.0"`, augments serializados por inteiro, bolsa como lista de chaves e o `record` da run.
- `characters.json`: `Character.getDto()` daquela versão, com `boardX`/`boardY` na posição do sprite em pixels (não a célula confirmada) e os itens equipados.
- `bench.json`: DTOs guardados com a lista de itens, embora esses itens já tivessem voltado à bolsa; inclui um id repetido.
- `store.json`: `StoreItem` com o DTO completo da oferta.

Os casos de dados incompletos (item ou augment removido, `items` ausente, número inválido, JSON corrompido) são montados nos próprios testes a partir desta base.
