# CI/CD — GitHub Actions

O workflow `.github/workflows/ci-cd.yml` testa todos os PRs e os pushes na `main`.
Somente na `main`, constrói a imagem no runner em paralelo com os testes, publica um
artefato com checksum e, só depois de testes e build verdes, publica a release pelo
runner self-hosted do servidor, sem SSH. Também aceita disparo manual na main.
Não utiliza registry, build no servidor ou pull de imagem em produção.

## Destino confirmado

- Repositório: `nandobfer/grimfight`.
- Runner: self-hosted no servidor, label `deploy-srv`.
- Diretório: `/home/burgos/code/grimfight`.
- Projeto/serviço Compose: `grimfight`.
- Imagem: `nandoburgos/grimfight:<sha-do-commit>`, plataforma `linux/amd64`.
- `.env` existente: `PORT=4010`; healthcheck: `http://127.0.0.1:4010/` (a porta é
  publicada em todas as interfaces; o healthcheck continua usando o loopback do servidor).

Imagem e plataforma estão fixadas no `env` do workflow. Não há build args públicos.
O nginx do host e o `.env` não são alterados. O servidor precisa de Docker Compose,
curl e sha256sum, que a imagem do runner já traz.

### Observabilidade em produção

O override `docker-compose.deploy.yml` requer Compose com suporte a `!reset` e a rede externa
`prometheus-network` existente. Ele substitui `network_mode: bridge` e seleciona a cópia de
`nginx/main.conf` em `/etc/nginx/production/`. O include relativo `metrics/*.conf` só encontra
o servidor de métricas nesse diretório. Prévias mantêm a bridge padrão e somente o listener 8080.

- Alvo do Prometheus: `http://grimfight:9464/metrics` na rede Docker. A porta 9464 não é publicada.
  A ACL verifica o IP do par TCP (`192.168.176.10`), sem aceitar cabeçalhos de proxy. Mudanças de IP
  exigem ajustar `nginx/metrics.conf`. `/metrics` e `/_status` retornam 404 na porta do jogo.
- `grimfight_nginx_http_requests_total` inclui coletas. O `stub_status` interno também informa
  conexões aceitas, atendidas, ativas e por estado (`reading`, `writing`, `waiting`).
  `grimfight_signaling_rooms` conta entradas registradas até fechamento ou expiração, sem identificar
  salas nem indicar jogadores simultâneos. O njs só lê o tamanho do dicionário durante a coleta.
- Umami: `src/platform/analytics.ts` carrega `https://analytics.nandoburgos.dev/script.js` de forma
  assíncrona no build de produção aberto em `https://grimfight.com.br/`. Ficam de fora o desktop,
  prévias, início offline e Do Not Track. A falha do tracker não impede jogar. Até dez mensagens podem
  aguardar o carregamento em memória; nada é gravado no save ou no inventário offline.
- Sem rastreamento automático: as páginas virtuais representam menu, modos, seleção e partida.
  `play_start` registra modo, solo/cooperativo e início/continuação quando a cena fica pronta. Cada
  cliente conta uma sessão até sair do jogo para o menu, incluindo reinícios e descidas de andar.
  `play_summary` agrupa vitórias e derrotas (rodadas na Torre; chefes vencidos e derrotas do grupo
  na Aventura) e a faixa média de FPS do Phaser em até 12 amostras, uma a cada 5 s de jogo visível
  e ativo. Sair da partida ou `pagehide` envia o saldo. Nenhum evento contém URL real, query, hash,
  referrer, seed, nome, código de convite, ID de jogador, sala ou partida.

## 1. Runner self-hosted e Environment

O job roda no **runner self-hosted** do servidor (labels `self-hosted` e `deploy-srv`), um serviço por
repositório no ambiente gerenciado "GitHub Runner" do Opex. O runner conecta no GitHub por HTTPS de saída e usa o
Docker rootless do host; o diretório de produção é montado nele no mesmo caminho. Não há SSH de entrada nem
credencial de deploy. Com o runner fora do ar, o job espera na fila.

O runner tem acesso ao Docker do servidor, então só o job `deploy` o usa, só na `main`. Isso não basta contra PR
de fork, cujo autor pode editar o workflow: o repositório também exige aprovação para rodar workflows de **todo
colaborador externo** (Settings → Actions → General). Não afrouxe essa regra nem aprove um PR de fork que mexa em
`.github/workflows` sem revisar.

Em **Settings → Environments**, o Environment `production` guarda as variáveis abaixo e deve
restringir o deploy à branch `main`. Se adicionar aprovação obrigatória, o deploy aguardará
aprovação. Não há secrets de deploy.

## 2. Environment variables

Cadastre em `production`:

| Variable | Valor |
| --- | --- |
| `DEPLOY_REMOTE_DIR` | `/home/burgos/code/grimfight` |
| `DEPLOY_PROJECT_NAME` | `grimfight` |
| `DEPLOY_HEALTHCHECK_URL` | `http://127.0.0.1:4010/` |
| `DEPLOY_SERVICE` | `grimfight` (opcional; padrão) |

```bash
gh variable set DEPLOY_REMOTE_DIR --env production --repo nandobfer/grimfight --body '/home/burgos/code/grimfight'
gh variable set DEPLOY_PROJECT_NAME --env production --repo nandobfer/grimfight --body 'grimfight'
gh variable set DEPLOY_HEALTHCHECK_URL --env production --repo nandobfer/grimfight --body 'http://127.0.0.1:4010/'
```

## 3. Proteger main

Em **Settings → Rulesets/Branches**, crie uma regra para `main`:

- Exigir pull request antes do merge.
- **Require status checks to pass before merging**: selecionar `Test`
  (job do workflow `CI/CD`, exibido em alguns lugares como `CI/CD / Test`).
- Exigir branch atualizada antes do merge, se desejado.
- Desabilitar bypass para administradores/automações se quiser bloqueio total.

O workflow sozinho não bloqueia merge. O check aparece após a primeira execução.
A disponibilidade de proteção de branch depende do plano/visibilidade do repositório.

## 4. Validação, quando solicitada

Confira o runner em **Settings → Actions → Runners** (`srv-grimfight`, online). Depois:
**Actions → CI/CD → Run workflow → main**. Deve passar por Test e Build image (em
paralelo) → Deploy production. Um PR executa somente Test. Um disparo manual em outra branch
não faz deploy. Nenhum deploy foi executado como parte da criação destes arquivos.

## Releases e rollback

Os manifests ficam em `.deploy/releases/<sha>/`. O `.env` original é usado
explicitamente. Não há `git pull`, sobrescrita do checkout ou limpeza global de
imagens. A imagem é importada, o container é recriado com
`up -d --no-build --pull never`, e o ID da imagem efetivamente em uso é conferido.
O healthcheck acessa o nginx pelo loopback do servidor; não testa gameplay no browser.
O arquivo compactado é removido após a tentativa de recriação. Releases e imagens
são mantidas para rollback e precisam de limpeza periódica deliberada.

Falha após a recriação **não faz rollback automático**: o job falha e informa a
imagem anterior. Para rollback, use uma release conhecida e sua tag correspondente:

```bash
cd /home/burgos/code/grimfight
# Substitua <sha-anterior> em todas as ocorrências:
GRIMFIGHT_IMAGE=nandoburgos/grimfight:<sha-anterior> docker compose \
  --project-directory "$PWD" --env-file "$PWD/.env" -p grimfight \
  -f .deploy/releases/<sha-anterior>/docker-compose.yml \
  -f .deploy/releases/<sha-anterior>/docker-compose.deploy.yml \
  up -d --no-build --pull never grimfight
```

No primeiro deploy, o container antigo pode usar uma tag sem release em `.deploy`.
Nesse caso, use os manifests da primeira release com a referência antiga mostrada
no log. Não use `docker restart`: ele não troca a imagem.

## Prévias acessíveis por IP:porta

O compose base publica a porta interna `8080` em todas as interfaces
(`0.0.0.0:${PORT}`) e não fixa `container_name`. Uma prévia sobe com projeto
Compose isolado e uma `PORT` da faixa reservada, sem tocar no container de produção:

```bash
PORT=7091 docker compose -p grimfight-gri-14 up -d --build
```

- `PORT` é obrigatório (o compose falha cedo sem ele) e é a única variável
  necessária para trocar a porta publicada; o nginx do container continua na `8080`.
- Como o nome do container não é fixado no compose base, `-p <projeto>` evita
  colisão com o container `grimfight` de produção.
- Não é necessário editar o nginx do host nem criar proxy reverso para abrir a
  prévia por IP:porta; o proxy de produção continua funcionando via
  `127.0.0.1:${PORT}` (TLS).
- O serviço usa `network_mode: bridge` (rede padrão do daemon): cada projeto `-p` de
  prévia não cria uma rede `<projeto>_default`, que esgotaria os pools de endereço do
  daemon (`all predefined address pools have been fully subnetted`). Redes antigas de
  prévias já removidas podem ser limpas com `docker network prune`.
- O firewall do host/provedor precisa liberar a porta reservada: bind correto não
  abre porta bloqueada externamente.
- Confira a configuração resolvida antes de subir, sem executar build:
  `PORT=7091 docker compose -p grimfight-gri-14 config`.

## Troubleshooting

- Cache do pnpm: instalar pnpm **antes** de setup-node no job Test; no deploy,
  `package-manager-cache: false`, pois Node 24 executa o script sem instalar pacotes.
- Job de deploy parado na fila: o runner está fora do ar; confira o ambiente "GitHub Runner" no Opex.
- Docker inacessível: o socket rootless de `burgos` precisa estar montado no container do runner.
- Healthcheck: confira `PORT=4010`, logs do container e a publicação da porta em
  todas as interfaces (`0.0.0.0`). O proxy do host continua apontando para `127.0.0.1:4010`.
- Falta de variable: falha antes de qualquer alteração remota.
- Espaço em disco: mantenha releases/imagens de rollback necessárias; não use prune global
  neste host, que pode executar outros projetos.
