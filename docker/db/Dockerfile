# Postgres do Supabase com o schema e o seed do Facilities embutidos.
# Os scripts rodam apenas na primeira inicialização (volume vazio).
FROM public.ecr.aws/supabase/postgres:17.12.0.002
COPY docker/db/99-00-roles.sql                               /docker-entrypoint-initdb.d/migrations/99-00-roles.sql
COPY supabase/migrations/20261202120000_estoque_setores.sql  /docker-entrypoint-initdb.d/migrations/99-10-estoque_setores.sql
COPY supabase/seed.sql                                       /docker-entrypoint-initdb.d/migrations/99-20-seed.sql
COPY supabase/migrations/20261202140000_auth_admin.sql       /docker-entrypoint-initdb.d/migrations/99-30-auth_admin.sql
