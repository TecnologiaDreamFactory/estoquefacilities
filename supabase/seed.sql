-- Gerado por scripts/gerar-seed-planilha.py a partir de:
-- Lista Materiais copa, limpeza e escritório.xlsx
-- Reexecutável: atualiza referência/quantidade sem apagar o saldo atual.

-- Aba "copa e limpeza" -> setor copa (49 itens)
insert into public.estoque_itens (setor_id, material, referencia, quantidade_mensal, unidade_mensal, sob_demanda, ordem) values
  ('copa', 'Açúcar', '1 kg', 8, 'unidades', false, 10),
  ('copa', 'Açúcar sachê', 'caixa 400 unid', null, null, true, 20),
  ('copa', 'Adoçante líquido', '100 ml', 10, 'unidades', false, 30),
  ('copa', 'Adoçante sachê', 'caixa 400 unid', null, null, true, 40),
  ('copa', 'Água com gás', '310ml', 100, 'unid', false, 50),
  ('copa', 'Água sanitária Bombona', '5 litros', 2, 'unidades', false, 60),
  ('copa', 'Água sem gás', '310ml', 100, 'unid', false, 70),
  ('copa', 'Álcool', '5 litros', 1, 'unidade', false, 80),
  ('copa', 'Álcool gel', null, null, null, true, 90),
  ('copa', 'Azeite sachê', 'caixa 100 unid', null, null, true, 100),
  ('copa', 'Café', '500g', 40, 'unidades', false, 110),
  ('copa', 'Cápsulas Lor', 'caixa 10 unid', 20, 'unidades', false, 120),
  ('copa', 'Chá camomila', 'pacote 10 unid', 2, 'pacotes', false, 130),
  ('copa', 'Chá capim cidreira', 'pacote 10 unid', 2, 'pacotes', false, 140),
  ('copa', 'Chá hortelã', 'pacote 10 unid', 2, 'pacotes', false, 150),
  ('copa', 'Chá verde', 'pacote 10 unid', 2, 'pacotes', false, 160),
  ('copa', 'Copo de água 200ml', 'caixa 48 unid', 2, 'caixas', false, 170),
  ('copa', 'Copo descartável água 200ml', 'tiras 50 unid', 40, 'unidades', false, 180),
  ('copa', 'Copo descartável Café 100ml', 'tiras 50 unid', 40, 'unidades', false, 190),
  ('copa', 'Desinfetante', '5 litros', 3, 'unidades', false, 200),
  ('copa', 'Detergente', '5 litros', 1, 'unidade', false, 210),
  ('copa', 'Detergente Yellow Pine', '5 litros', null, null, true, 220),
  ('copa', 'Difusor', '1 litro', 3, 'litros', false, 230),
  ('copa', 'Esponja', 'Pacote 4 unid', 10, 'unidades', false, 240),
  ('copa', 'Esponja Branca yellow pine', 'pacote 10 unid', null, null, true, 250),
  ('copa', 'Esponja Verde yellow pine', 'pacote 10 unid', null, null, true, 260),
  ('copa', 'Essência Eucalipto', '5 litros', null, null, true, 270),
  ('copa', 'Filtro de café 102', 'pacote', null, null, true, 280),
  ('copa', 'Guardanapo grande', 'pacote', 20, 'unidades', false, 290),
  ('copa', 'Guardanapo pequeno', 'pacote', 10, 'unidades', false, 300),
  ('copa', 'Leite', '1 litro', 40, 'unidades', false, 310),
  ('copa', 'Limpa vidro', '500 ml', 2, 'unidades', false, 320),
  ('copa', 'Luva tamanho G', 'unidade', null, null, true, 330),
  ('copa', 'Luva tamanho M', 'unidade', null, null, true, 340),
  ('copa', 'Lysoform Cloro', '500 ml', 8, 'unidades', false, 350),
  ('copa', 'Paleta de café madeira', 'pacote 25 unid', null, null, true, 360),
  ('copa', 'Pano de chão', 'unidade', 10, 'unidades', false, 370),
  ('copa', 'Papel higiênico', 'caixa 12000 folhas', 5, 'caixas', false, 380),
  ('copa', 'Papel toalha', 'caixa 5000 folhas', 10, 'caixas', false, 390),
  ('copa', 'Perfex (rolo)', 'rolo', 3, 'unidades', false, 400),
  ('copa', 'Sabão em pó', '1 kg', null, null, true, 410),
  ('copa', 'Sabonete líquido', '5 litros', 2, 'unidades', false, 420),
  ('copa', 'Saco de lixo 100L', 'pacote 100 unid', 2, 'pacotes', false, 430),
  ('copa', 'Saco de lixo 200L', 'pacote 100 unid', 2, 'pacotes', false, 440),
  ('copa', 'Saco de lixo 20L', 'pacote 100 unid', 2, 'pacotes', false, 450),
  ('copa', 'Sal sachê', 'caixa 1000 unid', null, null, true, 460),
  ('copa', 'Tira Grude', null, null, null, true, 470),
  ('copa', 'Veja Casa', '5 litros', 2, 'unidades', false, 480),
  ('copa', 'Veja Multiuso', '500 ml', null, null, true, 490)
on conflict (setor_id, material) do update set
  referencia = excluded.referencia, quantidade_mensal = excluded.quantidade_mensal,
  unidade_mensal = excluded.unidade_mensal, sob_demanda = excluded.sob_demanda, ordem = excluded.ordem;

-- Aba "recepção" -> setor recepcao (15 itens)
insert into public.estoque_itens (setor_id, material, referencia, quantidade_mensal, unidade_mensal, sob_demanda, ordem) values
  ('recepcao', 'Folha A4', 'caixa 10 unid', 1, 'caixa', false, 10),
  ('recepcao', 'Caneta Bic Azul', 'caixa 50 unid', null, null, true, 20),
  ('recepcao', 'Marcador quadro branco azul', 'caixa 12 unid', null, null, true, 30),
  ('recepcao', 'Marcador quadro branco preto', 'caixa 12 unid', null, null, true, 40),
  ('recepcao', 'Marcador quadro branco vermelho', 'caixa 12 unid', null, null, true, 50),
  ('recepcao', 'Pasta L', 'pacote 100 unid', null, null, true, 60),
  ('recepcao', 'Envelope Plástico A4', 'pacote 100 unid', null, null, true, 70),
  ('recepcao', 'Tesoura', 'unidade', null, null, true, 80),
  ('recepcao', 'Grampo para grampeador', 'pacote 5000 unid', null, null, true, 90),
  ('recepcao', 'Envelope A4', 'pacote 100 unid', null, null, true, 100),
  ('recepcao', 'Pilhas AA', 'pacote com 16 unid', 1, 'unid', false, 110),
  ('recepcao', 'Pilhas AAA', 'pacote com 16 unid', 1, 'unid', false, 120),
  ('recepcao', 'Bloco Flipchart', 'unidade', null, null, true, 130),
  ('recepcao', 'Post It pequeno', 'pacote 4 unid', null, null, true, 140),
  ('recepcao', 'Post It grande', 'unidade', null, null, true, 150)
on conflict (setor_id, material) do update set
  referencia = excluded.referencia, quantidade_mensal = excluded.quantidade_mensal,
  unidade_mensal = excluded.unidade_mensal, sob_demanda = excluded.sob_demanda, ordem = excluded.ordem;
