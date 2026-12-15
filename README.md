# Letícia Mello Spazio Beauty

Site da Letícia Mello Spazio Beauty (Arapongas-PR): Home, Serviços, Como chegar, Agendamento,
assistente virtual (Mel) e painel em `/admin`.

- Front: HTML/CSS/JS estático em `public/`
- API: funções serverless em `api/` (Vercel)
- Banco: Neon Postgres com RLS em todas as tabelas

Variáveis de ambiente (configuradas na Vercel, nunca no código):
`DATABASE_URL_ANON`, `DATABASE_URL_ADMIN`, `SESSION_PEPPER`.
