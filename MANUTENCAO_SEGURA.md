# BarberOS — manutenção segura e recuperação

## Referências de recuperação
- Código estável anterior: commit 8a65946cc39a5e3047cd2bb87d457b74fbc19105, branch backup/pre-hardening-2026-12-07.
- Supabase: projeto BarberOS. Não apagar, reinicializar nem reaplicar migrations já executadas.
- A migration 20261205223555_rc13_operating_exceptions.sql foi recuperada do histórico remoto original, não é uma nova alteração no banco.
- O histórico remoto tem versões registradas com nomes/datas diferentes de parte dos arquivos locais; não executar db push --include-all, migration repair nem db reset --remote sem reconciliação e teste em ambiente isolado.

## Backup de dados (fora do Git)
No painel do Supabase, confira Database > Backups e o plano contratado. No plano Free, execute a exportação lógica local regularmente. Siga https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore. Instale a CLI e Docker, confirme supabase db dump --help, obtenha a URL de conexão no painel e use a variável DB_URL apenas no terminal privado (nunca no Git).
Exporte roles, schema e dados em diretório privado, de preferência criptografado; guarde também os objetos do Storage e as configurações Auth/Vercel em cofre privado. Um dump SQL sozinho não contém os objetos do Storage. Verifique os arquivos e restaure em banco separado antes de confiar na cópia. Não envie dumps ou credenciais ao GitHub.
Frequência inicial sugerida: diária e antes de cada migration. Guarde versões fora da infraestrutura de produção.

## Homologação e segurança
- Executar npm ci e npm run check com Node 22.x; verificar deploy Ready e GET /api/v1/health, /api/v1/ready e /api/v1/legal/public.
- Validar login Super Admin, proprietário e funcionário, logout, dois tenants, vendas, caixa, agenda, exceções e estoque usando contas e dados de teste. O SQL supabase/tests/01_isolation.sql é para banco descartável, não produção.
- Revisar MFA com fluxo de cadastramento, desafio, recuperação e enforcement no servidor; não ativar bloqueio antes de homologar.
- A proteção contra senhas vazadas depende do plano. Não mudar plano ou faturamento sem autorização.
- Revisar Security Advisor e Performance Advisor antes/depois de cada alteração. Não criar políticas abertas nem remover índices apenas por estarem sem uso.
- Índices adicionais devem ser selecionados por consulta e plano de execução; avaliar bloqueios, custo de escrita e rollback. Preferir janela de manutenção e criação concorrente quando aplicável.
- Preservar APP_ORIGIN=auto e System Environment Variables, não mudar segredos. Monitorar erros 5xx, autenticação, disponibilidade do banco, armazenamento e limites. Não enviar tokens ou dados pessoais aos logs.
- Antes de comercializar, revisar plano de hospedagem, domínio e TLS, LGPD, restauração e isolamento.

## Rollback
Reverter o commit de manutenção ou usar a branch de recuperação. Para rollback do Vercel, identificar o deployment estável no painel. Não restaurar banco de produção sem cópia verificável e plano de recuperação.
