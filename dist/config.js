// Conexão com o backend (Supabase ou o ambiente local no Docker).
//
// Local: o serve-demo.mjs encaminha /rest/v1 e /auth/v1 para os containers,
// então a URL é a própria origem da página e não há chave.
//
// Supabase: troque para
//   url:     'https://<ref-do-projeto>.supabase.co'
//   anonKey: '<chave anon/publishable do projeto>'
// e aplique supabase/migrations + supabase/seed.sql no projeto.
// Se a página for aberta por outro servidor local (Live Server etc.), a API
// continua sendo a do serve-demo.mjs na porta 4173.
const outroServidorLocal = location.protocol === 'file:' ||
  (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.port !== '4173');

export const SUPABASE = {
  url: outroServidorLocal ? 'http://127.0.0.1:4173' : location.origin,
  anonKey: '',
};
