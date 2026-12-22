# Deploy e CI/CD

O build distribui [a PWA](game-pwa.md) na raiz. Preserve revalidação de `/sw.js`, `/offline.json`, `/manifest.json` e do HTML também no proxy externo. A instalação exige HTTPS ou loopback. Não compartilhar a origem de teste com produção: o escopo do worker abrange a raiz.

A imagem inclui o módulo HTTP njs do próprio nginx sem privilégios. A exceção D7 de 19/12/2026 restringe o assinador à Aventura. O Compose lê `.env.adventure` opcional em tempo de execução e separa canais pelo nome do projeto. Consulte [operação e teste do multiplayer](../docs/adventure-multiplayer.md). A ausência do arquivo preserva a Torre e o solo.

- `.github/workflows/ci-cd.yml`: testes Vitest em PRs e main; build da imagem Docker
  somente no runner do GitHub, em paralelo com os testes; deploy automático somente em
  main e só depois de `Test` e `Build image` verdes.
- `.github/workflows/desktop.yml`: gera e testa os pacotes do [aplicativo desktop](desktop-app.md)
  como artefatos, sem publicar e sem bloquear o deploy. Publicar o site na main também
  entrega o conteúdo novo aos aplicativos instalados, pelo `offline.json`.
- O deploy roda no runner self-hosted do servidor, sem SSH nem credenciais; veja
  `docs/ci-cd.md`, "Runner self-hosted".
- Actions fixadas por SHA, permissões mínimas, variáveis no Environment `production`. A proteção de main é configurada no GitHub,
  não pelo YAML; o check obrigatório é o job `Test` do workflow `CI/CD`.
- Concurrency serializa o pipeline por ref sem cancelar deploys em andamento.
- `Test` reúne quatro shards do Vitest e o teste de toque no Chromium em paralelo.
  O CI compara o merge com a base do PR ou o push com o SHA anterior. Se o diff
  não afetar o Creature Rig, suas entradas, saídas ou dependências, o teste do
  exportador usa `RIG_PORTRAIT_SAMPLE=dranho`, incluindo os casos de arquivo
  ausente e pixel alterado. A exportação completa é o padrão local, manual,
  em mudanças relacionadas e quando a comparação não está disponível.
- `scripts/deploy-production.ts`: valida configuração e pré-requisitos, confere
  checksum, copia os manifests para releases isoladas, importa imagem e recria o serviço sem build/pull. Confere o ID
  efetivo da imagem e disponibilidade HTTP no servidor.
- `docker-compose.deploy.yml` recebe `GRIMFIGHT_IMAGE`, impede pull e fixa o
  `container_name` de produção. O Compose usa explicitamente o diretório de
  produção e seu `.env`; não altera o checkout, não roda git pull, não muda o
  proxy nginx e não envia secrets no artefato.
- O compose base publica a porta interna fixa `8080` em todas as interfaces
  (`0.0.0.0:${PORT}`), então a aplicação responde direto em IP:porta sem
  depender de proxy reverso; `PORT` é obrigatório e vem do `.env`. O compose base
  não fixa `container_name`, permitindo que prévias subam em projeto Compose
  isolado (`docker compose -p <projeto>`). Também usa `network_mode: bridge`
  (bridge padrão do Docker), para que cada prévia não crie uma rede
  `<projeto>_default`: com muitas prévias vivas, o pool de endereços do daemon
  rootless esgotava e o `up` falhava ao criar a rede. A porta publicada não muda.
- Atualização a partir do compose anterior (com rede própria): o `up` recria o
  container na bridge padrão, mas não apaga a `<projeto>_default` antiga, que
  continua ocupando uma sub-rede do pool. O deploy não faz essa limpeza (nada de
  prune global). Depois de atualizar cada projeto (produção `grimfight`, prévias
  `grimfight-gri-<n>`), remova a rede antiga só quando ela estiver sem containers:
  `docker network ls --filter label=com.docker.compose.project=<projeto> --filter label=com.docker.compose.network=default --format '{{.Name}}'`,
  conferir `docker network inspect -f '{{len .Containers}}' <rede>` igual a `0` e
  então `docker network rm <rede>`. Enquanto o container antigo existir, a rede
  tem um container e não deve ser removida; prévias ainda no compose antigo
  continuam usando a delas até serem reconstruídas ou derrubadas
  (`docker compose -p <projeto> down` remove a rede junto).
- Mantém manifests/imagens para rollback manual; remove apenas o arquivo da imagem
  após a tentativa de recriação. Não há rollback automático ou prune global.
- O deploy executa TypeScript com Node nativo, sem instalar dependências. Cache de
  package manager é desabilitado nesse job; no job de testes, pnpm precede setup-node.
- `__tests__/deployment/deploy-production.test.ts`: dependências injetadas, sem
  rede/Docker; cobre configuração, ausência de SSH/SCP, isolamento de release, checksum,
  arquitetura, ordem dos comandos, falhas e disponibilidade.
- Operação, Secrets/Variables, proteção de branch, rollback e armadilhas:
  `docs/ci-cd.md`. Não executar testes, builds ou deploys locais sem pedido explícito.
