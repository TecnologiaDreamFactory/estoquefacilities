-- Senhas dos papéis de serviço (igual ao docker-compose oficial do Supabase).
\set pgpass `echo "$POSTGRES_PASSWORD"`
alter user authenticator with password :'pgpass';
alter user supabase_auth_admin with password :'pgpass';
