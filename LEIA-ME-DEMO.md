# Facilities · demonstração local

Execute `Iniciar demonstracao.cmd` e acesse http://localhost:4173.

A aplicação está em `dist/`. Não exige instalação de dependências. O Node portátil está em `C:\repositorios\tools\node-v22.16.0-win-x64`.

- Dados de exemplo e alterações são salvos apenas no localStorage deste navegador e nesta origem. Não são compartilhados com outras pessoas. Limpar os dados do navegador remove os registros.
- O seletor de perfil simula admin, editor e leitor. Não representa autenticação nem segurança para produção.
- Admin cadastra e edita produtos, parâmetros e movimentações. Editor registra movimentações. Leitor consulta e exporta sugestões.
- Os saldos são calculados pelo histórico. Saídas que deixariam saldo negativo, inclusive retroativamente, são bloqueadas.
- O custo unitário da saída fica guardado no movimento. Gasto = quantidade × custo da saída. O valor do estoque usa o custo de referência do cadastro; esta demonstração não implementa custeio contábil por lote.
- A quinzena é 1–15 ou 16–último dia. Mês e ano seguem o calendário. A média diária divide o consumo pelos dias corridos decorridos, incluindo hoje e dias sem consumo. Datas atuais usam America/Sao_Paulo.
- Sugestão de compra = max(0, max(mínimo, ceil(consumo médio diário dos últimos 30 dias × (30 + prazo de entrega))) − saldo). Não envia pedidos.
- Identidade visual consultada em https://df.trestech.com.br/: Outfit, branco, azul #0099ef e gradiente #00c2ff → #0047ff. A aplicação adapta esses elementos para um painel operacional; não implica integração com sistemas da empresa.

Validação: `node test-demo.mjs`. Para recomeçar, use o perfil Admin em Perfis de acesso → Restaurar dados de exemplo.

O restante do diretório mantém o modelo inicial do Sites; a demonstração utiliza somente `dist/`, `serve-demo.mjs` e seu iniciador. Não há publicação remota.
