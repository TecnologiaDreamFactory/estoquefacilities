# Facilities · demonstração local

Execute `Iniciar demonstracao.cmd` e acesse http://localhost:4173.

A aplicação está em `dist/`. Não exige instalação de dependências. O Node portátil está em `C:\repositorios\tools\node-v22.16.0-win-x64`.

- Movimentações, Consumo e Compras usam dados de exemplo salvos apenas no localStorage deste navegador e nesta origem. Não são compartilhados com outras pessoas. Limpar os dados do navegador remove esses registros.
- O acesso exige login (veja "Login, perfis e área de admin" abaixo). O papel do usuário (admin, editor ou leitor) vem do banco.
- Admin cadastra e edita produtos, parâmetros e movimentações. Editor registra movimentações. Leitor consulta e exporta sugestões.
- Movimentações, Consumo e Compras ainda usam o localStorage. Só o estoque por setor, os usuários e o histórico ficam no banco.
- Os saldos são calculados pelo histórico. Saídas que deixariam saldo negativo, inclusive retroativamente, são bloqueadas.
- O custo unitário da saída fica guardado no movimento. Gasto = quantidade × custo da saída. O valor do estoque usa o custo de referência do cadastro; esta demonstração não implementa custeio contábil por lote.
- A quinzena é 1–15 ou 16–último dia. Mês e ano seguem o calendário. A média diária divide o consumo pelos dias corridos decorridos, incluindo hoje e dias sem consumo. Datas atuais usam America/Sao_Paulo.
- Sugestão de compra = max(0, max(mínimo, ceil(consumo médio diário dos últimos 30 dias × (30 + prazo de entrega))) − saldo). Não envia pedidos.
- Identidade visual consultada em https://df.trestech.com.br/: Outfit, branco, azul #0099ef e gradiente #00c2ff → #0047ff. A aplicação adapta esses elementos para um painel operacional; não implica integração com sistemas da empresa.

Validação: `node test-demo.mjs`. Para recomeçar, use o perfil Admin em Perfis de acesso → Restaurar dados de exemplo.

O restante do diretório mantém o modelo inicial do Sites. A aplicação usa somente `dist/`, `serve-demo.mjs` e seu iniciador, além do banco descrito abaixo. A publicação está descrita em "Publicação" no fim deste arquivo.

## Estoque por setor (Recepção, Copa, Rooftop) · banco de dados

Em **Estoque** há três módulos: Estoque Recepção, Estoque Copa e Estoque Rooftop. Eles seguem as colunas da planilha `planilhas/Lista Materiais copa, limpeza e escritório.xlsx`: Material, Referência e Quantidade mensal. Cada item também tem saldo atual, quantidade a comprar e observação. Esses dados ficam no banco, não no localStorage.

- Recepção: aba "recepção" (15 itens). Copa: aba "copa e limpeza" (49 itens). Rooftop: não há aba na planilha, então o setor começa vazio.
- A comprar = max(quantidade mensal − saldo atual, 0). Itens sob demanda ficam fora desse cálculo.

**Banco local (Docker):** `docker compose up -d --build`
- Postgres (imagem do Supabase): `postgresql://postgres:postgres@127.0.0.1:54330/postgres`
- API REST (PostgREST, a mesma API do Supabase): `http://127.0.0.1:54331`
- Autenticação (GoTrue, o mesmo serviço do Supabase Auth): `http://127.0.0.1:54332`
- O `serve-demo.mjs` encaminha `/rest/v1/*` e `/auth/v1/*` para esses serviços. Por isso o app usa os mesmos caminhos do Supabase e o navegador fala só com `http://localhost:4173`.
- Se a página for aberta por outro servidor local (Live Server do VS Code, por exemplo), o app usa a API em `http://127.0.0.1:4173`. Por isso o `serve-demo.mjs` precisa estar rodando mesmo nesse caso.
- Para zerar o banco e recarregar a planilha: `docker compose down -v && docker compose up -d --build`. Depois disso, crie o primeiro admin de novo (veja abaixo).
- Se a planilha mudar, gere o seed de novo com `python scripts/gerar-seed-planilha.py` (requer `pip install openpyxl`). Também é possível importar pela área de admin.

**Supabase:**
1. Aplique `supabase/migrations/*.sql` em ordem e depois `supabase/seed.sql` (com `supabase db push` ou pelo SQL Editor).
2. Em `dist/config.js`, preencha `url: 'https://<ref>.supabase.co'` (sem `/rest/v1`) e `anonKey` com a chave anon do projeto. Nunca coloque a chave service_role no app.
3. Em Authentication → Providers, desligue o cadastro público ("Allow new users to sign up"). Os usuários são criados pela área de admin.
4. Crie o primeiro admin no SQL Editor (veja abaixo).

## Login, perfis e área de admin

O login usa o Supabase Auth (GoTrue no Docker local). A sessão fica salva no navegador e é renovada automaticamente.

**Primeiro admin** (SQL Editor do Supabase, ou `docker exec -it estoquefacilities-db psql -U supabase_admin -d postgres` no local):

```sql
select public.criar_usuario_interno('voce@empresa.com', 'uma-senha-forte', 'Seu nome', 'admin');
```

Essa função só pode ser chamada direto no banco, não pela API.

**Usuários de teste do Docker local:** `admin@facilities.local` e `editor@facilities.local`, ambos com a senha `Facilities@2026`. O editor tem acesso só à Copa. Troque essas senhas, ou exclua os usuários, antes de usar o ambiente com outras pessoas.

**Papéis:**
- **Admin:** vê todos os setores e a área de admin.
- **Editor:** vê só os setores liberados para ele. Pode alterar apenas o saldo atual e a observação dos itens.
- **Leitor:** só consulta os setores liberados.
- Um usuário inativo ou sem perfil consegue entrar, mas vê uma tela de acesso bloqueado.

Essas regras são aplicadas no banco por RLS e triggers, não só na interface. O banco também impede remover ou rebaixar o último admin ativo.

**Área de admin** (menu Administração, visível só para admins):
- **Usuários:** criar, editar nome e papel, ativar ou desativar, definir os setores de cada usuário, trocar a senha (isso encerra as sessões abertas do usuário) e excluir.
- **Setores:** criar, renomear, escolher ícone, reordenar, ativar ou desativar. Só é possível excluir um setor sem itens. Os setores ativos aparecem no menu Estoque.
- **Importar planilha:** aceita `.xlsx` ou `.csv`. Você escolhe a aba e o setor de destino e vê uma prévia com itens novos, atualizados e fora da planilha. A importação não altera o saldo atual dos itens que já existem. Remover os itens que estão fora da planilha é opcional.
- **Histórico:** mostra cada alteração em itens, setores e usuários, com autor, data e campos alterados. Dá para filtrar por tabela e por setor.

## Tema claro e escuro

O botão de sol e lua, no topo e na tela de login, alterna o tema com uma transição circular. O tema padrão é o claro. A escolha fica salva no navegador.

## Visual e movimento

O visual segue o style guide de df.trestech.com.br: fonte Outfit, cores `#0d0e12`, `#5d6c7b` e `#0099ef`, gradiente `19deg #00c2ff → #0047ff`, títulos em minúsculas e botões em pílula.

- As animações estão em `dist/fx.js` e usam GSAP 3.15 com ScrollTrigger e Lenis 1.3. As bibliotecas ficam em `dist/vendor/`, então funcionam sem internet.
- Se o sistema estiver com "reduzir movimento" ligado ou se as bibliotecas não carregarem, a interface aparece sem animação.
- O Lenis suaviza só a rolagem por mouse ou trackpad. No celular, a rolagem continua nativa.
- **Até 960 px:** o menu lateral vira uma gaveta, aberta pelo botão de hambúrguer no topo. Não há barra no rodapé.
- **Até 720 px:** as tabelas viram cartões e o formulário abre como folha inferior.
- A favicon e os ícones de tela inicial ficam em `dist/icons/` e foram gerados a partir de `lib/logo1.png`.

## Navegação e listas

- **Menu lateral (desktop):** o botão com a seta, ao lado da logo, recolhe o menu para a esquerda. Recolhido, o menu mostra só os ícones, e o nome de cada um aparece num balão ao passar o mouse. A escolha fica salva no navegador.
- **Estoque em sanfona:** a seta ao lado de "Estoque" abre e fecha a lista de setores. Ao entrar num setor, a lista abre sozinha.
- **Paginação:** toda lista mostra 20 registros por página, com os botões ‹ 1 2 3 › abaixo dela. Editar um saldo mantém a página atual. Buscar ou filtrar volta para a página 1. O código fica em `dist/lists.js`.
- **Busca:** toda lista com mais de 5 registros tem um campo de busca. A busca ignora acentos e maiúsculas e procura em todas as colunas. No Estoque e nos setores vale a busca própria da página.
- **Busca no Histórico:** o Histórico carrega 60 registros por vez, pelo botão "carregar mais", e a busca procura só no que já foi carregado.

## Publicação

- **Site:** https://estoque-facilities-phi.vercel.app. É um projeto da Vercel na conta tecnologiadreamfactory, publicado a partir de `dist/`. É estático: só os arquivos da tela, sem banco nem login.
- **Código:** https://github.com/TecnologiaDreamFactory/estoquefacilities. As mudanças estão no pull request #1 (ramo `estoque-setores-admin`) e ainda precisam ser juntadas ao `main`. O repositório é público. A pasta `planilhas/` não foi enviada, mas o `supabase/seed.sql` contém a lista de materiais.
- **Vercel e GitHub não estão ligados:** juntar o PR não atualiza o site. Para publicar de novo, envie o conteúdo de `dist/` com `npx vercel deploy --prod`. Outra opção é ligar o repositório ao projeto da Vercel, para que cada mudança no `main` publique o site sozinha.

### Pendente: subir o banco

Enquanto o banco não for publicado, **o login não funciona no site da Vercel**: o pedido para `/auth/v1` recebe 404. O login só funciona no ambiente local, com o Docker e o `serve-demo.mjs` rodando.

Para conectar:

1. Criar o projeto no Supabase. Anote a URL (`https://<ref>.supabase.co`) e a chave anon.
2. Aplicar `supabase/migrations/*.sql` em ordem e depois `supabase/seed.sql`.
3. Em Authentication → Providers, desligar o cadastro público.
4. Criar o primeiro admin no SQL Editor com `criar_usuario_interno` (veja "Login, perfis e área de admin").
5. Preencher `url` e `anonKey` em `dist/config.js`. Nunca use a chave service_role.
6. Publicar de novo na Vercel e testar o login no site.
7. Depois, levar Movimentações, Consumo e Compras do localStorage para o banco.
