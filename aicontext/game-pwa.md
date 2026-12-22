# Instalação e pacote solo

`src/main.tsx` inicializa `PwaRegistration` uma vez, fora do StrictMode. `PwaMenu` assina o estado sem depender da cena. Prompt nativo e disponibilidade offline são independentes. Produção em contexto seguro registra `/sw.js` com escopo raiz; `/preview` fica fora do fluxo de preparação.

`vite/pwaInventory.mjs` monta a lista pública a partir de temas, tamanhos, catálogo de criaturas, registros de itens e efeitos e saída do Vite. Novos recursos consumidos fora desses catálogos devem entrar no inventário e nos testes. Preserve as URLs dos dois membros de cada atlas. `offline.json` expõe o inventário, que também define o pacote e a atualização do [aplicativo desktop](desktop-app.md); o mesmo mapa integra o worker, impedindo que uma publicação concorrente mude o mapa em uso.

O Cache Storage próprio guarda respostas por SHA-256. Instalar exige concluir a verificação; a instalação interrompida deixa conteúdo reutilizável. O ciclo nativo mantém o novo worker em espera enquanto há clientes antigos. A ativação limpa os hashes órfãos. A navegação só mapeia a raiz e o HTML inicial. Não armazenar dados de sala ou de partida no cache de distribuição. A volta ao primeiro plano revalida o registro e o conteúdo.

`pnpm pwa:icons` deriva os ícones do mesmo estandarte de `assets-src/arenas/shared/courtyard.ts`. Verifique também `pnpm exec node assets-src/arenas/shared/preparation.ts --check` ao alterar a composição compartilhada.
