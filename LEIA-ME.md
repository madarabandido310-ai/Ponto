# FITTRACK Cloud + FIT AI — arquivos de fundação

Estes arquivos preparam a infraestrutura; **não ativam ainda** sincronização nem chat no site atual. O frontend existente continua usando IndexedDB até a integração de login, operações de dados e interface ser desenvolvida e testada.

## Conteúdo
- `supabase/schema.sql`: tabelas iniciais com Row Level Security e bucket privado para fotos.
- `cloudflare/worker.js`: endpoint de IA que valida o token do Supabase antes de chamar o Gemini.
- `cloudflare/wrangler.toml.example`: exemplo de configuração do Worker.

## Ordem de configuração
1. Criar projeto Supabase na conta do titular adulto e executar `supabase/schema.sql` no SQL Editor.
2. Configurar autenticação e URLs autorizadas para o domínio GitHub Pages.
3. Criar Worker Cloudflare a partir de `cloudflare/worker.js`.
4. Configurar os secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `GEMINI_API_KEY` no painel Cloudflare. Não colocar esses valores em HTML, JavaScript público ou GitHub.
5. Definir `ALLOWED_ORIGIN` para a origem exata do GitHub Pages e `GEMINI_MODEL` para um modelo realmente disponível na conta/região.

## Segurança e privacidade
- Não usar chave `service_role` no navegador ou nesse Worker.
- Fotos são privadas no bucket `progress-private`; não tornar o bucket público.
- Não enviar fotos corporais, nome completo, data de nascimento ou dados de saúde desnecessários à IA.
- Verificar os termos de privacidade e as cotas do plano gratuito do provedor antes de enviar dados.
- O FIT AI é educativo e não substitui profissional de educação física ou profissional de saúde.

## Migração
Antes de qualquer migração, exportar o backup JSON do site atual e manter uma cópia segura. A futura migração deve mostrar prévia, evitar duplicatas e não apagar os dados locais até a conferência da cópia na nuvem.

## Próxima implementação necessária
- Login Supabase no frontend.
- Sincronização CRUD das fichas, sessões, medidas e diário.
- Upload e leitura de fotos com URLs assinadas e privadas.
- Importador do backup JSON do IndexedDB.
- Aba de chat FIT AI chamando o Worker com token de sessão.
- Testes de segurança, permissões e sincronização em dois dispositivos.
