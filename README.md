# Aletec App — Gestão Comercial e Controle de Estoque

Sistema web desenvolvido para centralizar a operação comercial e o controle físico de placas eletrônicas da Aletec, substituindo controles manuais por uma interface ágil, organizada e integrada à API oficial do Mercado Livre.

## Principais módulos

- **Dashboard**: indicadores reais da operação (Estoque disponível, Vendas do mês, Saldo recebido e Devoluções), gráfico interativo de faturamento/unidades vendidas (`7d`, `30d`, `6m`, `12m`), estoque por status, marcas mais vendidas e últimas movimentações.
- **Estoque**: cadastro de modelos (`Marca`, `PN`, `Categoria`, `Valor`) e unidades físicas individuais (`Número de série`, `Localização/Caixa`, `Foto` e `Status`: *Em estoque*, *Anunciada*, *Utilizada*, *Vendida* e *Devolvida*), com pesquisa unificada e importação/exportação CSV.
- **Vendas**: histórico completo com valor bruto, valor líquido, previsão de recebimento, confirmação de recebimento e consulta por período.
- **Devoluções**: acompanhamento diferenciado entre **solicitações em aberto** (`requested`) e **devoluções confirmadas** (`confirmed`), registro de custos/prejuízos e preservação total do histórico da venda original.
- **Mercado Livre**: autenticação OAuth 2.0 com PKCE no backend, sincronização e vínculo de anúncios publicados (`MLB...`) com unidades ou modelos, webhook idempotente verificado na API oficial e reconciliação periódica.
- **Relatórios**: fechamento financeiro por período, histórico mensal consolidado, giro por marca/categoria e exportação CSV dedicada.

## Stack tecnológica

- **Next.js 15** (App Router + Route Handlers para o backend seguro)
- **React 19**
- **Tailwind CSS 4** (tema escuro grafite/carvão padrão)
- **Supabase** (PostgreSQL + Auth + Row Level Security)
- **Motion** & **Lucide React**

## O que aprendi com o projeto

O Aletec surgiu de uma necessidade real do meu pai, que realizava o controle de placas manualmente em um caderno. Por iniciativa própria, desenvolvi uma solução para tornar a busca e o controle dos produtos mais rápidos e organizados.

Durante o desenvolvimento, aprofundei meus conhecimentos em React e JavaScript e aprendi a trabalhar com o Supabase para autenticação e persistência de dados. Também evoluí na organização de projetos, validação de informações e resolução de problemas.

Utilizei IA como ferramenta de apoio durante o desenvolvimento, principalmente para pesquisar soluções, identificar problemas e revisar implementações. Isso me permitiu aprender na prática e entender melhor cada parte do projeto.

## Estrutura do projeto

```text
app/
  api/mercadolivre/    # Rotas server-side (OAuth, status, anuncios, webhook e reconciliacao)
  globals.css          # Tokens do tema escuro e estilos base
  layout.jsx           # Root layout com AuthProvider e ThemeProvider
  page.jsx             # Entrada principal

src/
  components/          # FloatingNavbar, SalesChart, modais e primitivos de UI (ui/)
  hooks/               # useProdutos (orquestracao de estoque, vendas e devolucoes)
  lib/server/          # Clientes exclusivos de servidor (Supabase Admin, Mercado Livre OAuth/Sync)
  services/            # Acesso padronizado ao Supabase e rotas internas
  utils/               # Calculos reais, formatadores, CSV e validacoes
  views/               # HomeView, InventoryView, SalesView, ReturnsView, MercadoLivreView, ReportsView

supabase/
  migrations/          # Evolucao versionada do banco PostgreSQL e politicas RLS
```

## Configuração local

### 1. Instalar dependências

```bash
npm install
```

### 2. Variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha:

```env
# Cliente / Publicas
NEXT_PUBLIC_SUPABASE_URL="https://seu-projeto.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="sua-anon-key"

# Exclusivas de Backend (NUNCA exponha com NEXT_PUBLIC_)
SUPABASE_SERVICE_ROLE_KEY="sua-service-role-key"
ML_APP_ID="app-id-do-devcenter"
ML_CLIENT_SECRET="client-secret-do-devcenter"
ML_REDIRECT_URI="http://localhost:3000/api/mercadolivre/oauth/callback"
ML_WEBHOOK_SECRET=""
CRON_SECRET=""
```

### 3. Banco de dados (Supabase)

Aplique as migrations da pasta `supabase/migrations/` em ordem cronológica no projeto Supabase, incluindo:

1. `20261126200000_evolve_sales_and_returns.sql` (previsão de recebimento, origem da venda e status de devolução solicitada vs. confirmada)
2. `20261126201500_harden_rls_policies.sql` (políticas RLS restritas a `authenticated`)
3. `20261126203000_mercadolivre_integration.sql` (`ml_accounts`, `ml_listings` e `ml_webhook_events`)

### 4. Comandos de desenvolvimento e validação

```bash
npm run dev     # Servidor de desenvolvimento
npm run lint    # Verificacao estatica ESLint
npm run build   # Build de producao Next.js
```

## Licença

Projeto privado — Gustavo Dornellas. Todos os direitos reservados.
