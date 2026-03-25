# 🧩 Catálogo de Produtos com Controle de Estoque

Este projeto é um sistema de **catálogo de produtos com controle de estoque**, desenvolvido como parte de um **desafio técnico de programação**. Ele inclui gerenciamento de categorias, produtos, movimentações de estoque e regras de negócio como atualização automática do estoque e alertas para produtos com baixa quantidade.

---

## 🔹 Funcionalidades

### Categorias
- Criar, listar, editar e excluir categorias.
- Cada categoria pode ter um ou mais produtos.

### Produtos
- Criar, listar, editar e excluir produtos.
- Campos do produto:
  - Nome
  - Descrição
  - Preço
  - Quantidade em estoque
- Vinculação de cada produto a uma categoria.
- Exibição de alerta visual quando o estoque está baixo (menos de 5 unidades).

### Movimentações de Estoque
- Registrar entrada ou saída de estoque para produtos.
- Campos da movimentação:
  - Tipo (entrada/saída)
  - Quantidade
  - Data
- Atualização automática da quantidade em estoque.
- Regras de negócio:
  - Não permitir saída de estoque maior que a quantidade disponível.

---

## 🔹 Diferenciais Implementados

- Sistema de login simples com autenticação.
- Dashboard com métricas:
  - Produtos com estoque baixo.
  - Movimentações recentes de estoque (entrada/saída).

---

## 🔹 Usuário de Teste

Para facilitar os testes da aplicação, utilize o usuário abaixo:

- **Email:** `email@gmail.com`  
- **Senha:** `123456`

---

## 🔹 Como Executar o Projeto Localmente

1. Clone o repositório:
```bash
git clone https://github.com/seu-usuario/seu-repositorio.git
