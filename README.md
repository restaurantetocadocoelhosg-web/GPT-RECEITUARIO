# DESATIVADO - NAO USAR

> **Este repositorio foi descontinuado em 06/07/2026.**
> NAO fazer alteracoes, melhorias ou deploy a partir daqui (vale para humanos e IAs).
> O projeto ATIVO que substitui este e: **RECEITUARIOS** (mesma organizacao).

---

# 🐰 Receituário — Toca do Coelho

Sistema de receituário digital para o Restaurante Toca do Coelho, pronto para GitHub + Railway + Supabase.

## Versão 4.0 — Ficha técnica em alta definição

Esta versão mantém o app atual e adiciona recursos de ficha técnica profissional para restaurante:

- Cadastro de receitas com foto, ingredientes e modo de preparo.
- Campos avançados de ficha técnica: descrição para cardápio, tipo de uso, rendimento total, peso por porção, perda no preparo, custo total, custo por kg, preço sugerido e margem.
- Controle de alergênicos.
- Informação nutricional básica: calorias, proteínas, carboidratos, gorduras, fibras e sódio.
- Revisão com Organizador IA: usa Claude Sonnet quando configurado; se não houver chave, usa revisão local automática.
- Painel do Organizador no Admin.
- Botão “🤖 Revisar” dentro de cada receita.
- Impressão A4/térmica atualizada com ficha técnica.
- Modo Cozinha, busca por prato e busca por ingrediente mantidos.

## Organizador Claude Sonnet

Para ligar o Claude no Railway, cadastre estas variáveis de ambiente:

```bash
ANTHROPIC_API_KEY=sua_chave_da_anthropic
CLAUDE_MODEL=claude-sonnet-4-20250514
```

O nome do modelo fica configurável em `CLAUDE_MODEL`. Assim, se a Anthropic atualizar o Sonnet, basta trocar a variável no Railway sem alterar código.

Sem `ANTHROPIC_API_KEY`, o app continua funcionando usando `organizador_local`, que revisa campos obrigatórios, ingredientes, preparo, custos, rendimento e alergênicos.

## Deploy no Railway

1. Suba este repositório no GitHub.
2. Conecte o repositório ao Railway.
3. Defina as variáveis obrigatórias:

```bash
JWT_SECRET=uma_chave_grande_e_segura
SUPABASE_URL=sua_url_supabase
SUPABASE_SERVICE_ROLE_KEY=sua_service_role_key
ADMIN_PASS=senha_inicial_do_admin
```

4. Opcionalmente, defina:

```bash
ANTHROPIC_API_KEY=sua_chave_da_anthropic
CLAUDE_MODEL=claude-sonnet-4-20250514
```

5. Execute o `setup.sql` no Supabase SQL Editor ou use a action de migração do GitHub.
6. Faça o deploy no Railway.

## Migração Supabase

O arquivo `setup.sql` cria as tabelas e também adiciona as novas colunas com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, então pode ser executado em um banco existente sem apagar dados.

Novos campos em `rcv4_recipes`:

- `descricao`
- `tipo_uso`
- `rendimento_total`
- `peso_porcao`
- `perda_preparo`
- `custo_total`
- `custo_kg`
- `preco_sugerido`
- `margem_lucro`
- `alergenicos`
- `nutricional`
- `claude_review`

## Login inicial

- Usuário: `admin`
- Senha: valor definido em `ADMIN_PASS`

## Estrutura

```text
├── public/
│   ├── index.html
│   ├── manifest.json
│   ├── icon-192.png
│   ├── icon-512.png
│   └── banner.png
├── server.js
├── database.js
├── setup.sql
├── package.json
└── railway.toml
```
