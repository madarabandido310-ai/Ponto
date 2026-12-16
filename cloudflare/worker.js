/**
 * FITTRACK FIT AI — Cloudflare Worker
 * Required secrets: SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY
 * Required vars: GEMINI_MODEL, ALLOWED_ORIGIN
 * Never put secrets in GitHub Pages JavaScript.
 */
function makeHeaders(origin, allowedOrigin) {
  const permitted = allowedOrigin || "";
  const corsOrigin = origin && (permitted === "*" || origin === permitted) ? origin : "null";
  return {
    "Access-Control-Allow-Origin": corsOrigin,
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  };
}
function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status: status || 200, headers });
}
export default {
  async fetch(request, env) {
    const headers = makeHeaders(request.headers.get("Origin"), env.ALLOWED_ORIGIN);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return json({ error: "Método não permitido." }, 405, headers);
    if (headers["Access-Control-Allow-Origin"] === "null") return json({ error: "Origem não autorizada." }, 403, headers);

    const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.GEMINI_API_KEY || !env.GEMINI_MODEL) {
      return json({ error: "Configuração ou autenticação ausente." }, 401, headers);
    }

    // Validate the Supabase access token. Never trust a user_id supplied by the browser.
    const authResponse = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
    });
    if (!authResponse.ok) return json({ error: "Sessão inválida. Entre novamente." }, 401, headers);

    let body;
    try { body = await request.json(); } catch { return json({ error: "JSON inválido." }, 400, headers); }
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const trainingContext = typeof body.trainingContext === "string" ? body.trainingContext.slice(0, 5000) : "";
    if (!message || message.length > 3000) return json({ error: "Mensagem vazia ou muito longa (máximo 3000 caracteres)." }, 400, headers);

    const system = [
      "Você é FIT AI, um assistente educativo de treino e atividade física. Responda em português brasileiro.",
      "Use o histórico fornecido apenas como contexto; nunca invente dados ou resultados.",
      "Sugira rotinas gerais e progressão conservadora, respeitando experiência, disponibilidade, descanso e limitações relatadas.",
      "Não diagnostique, não prescreva dietas extremas e não incentive treinar com dor ou ignorar lesões.",
      "Não estime percentual de gordura ou massa muscular apenas com peso e idade; composição corporal exige método apropriado.",
      "Em caso de dor, lesão, condição médica ou dúvida clínica, recomende procurar profissional qualificado.",
      "Não solicite fotos corporais, nome completo, data de nascimento ou dados pessoais desnecessários."
    ].join(" ");

    const contents = [
      ...history.filter(x => x && ["user", "model"].includes(x.role) && typeof x.text === "string")
        .map(x => ({ role: x.role, parts: [{ text: x.text.slice(0, 1500) }] })),
      { role: "user", parts: [{ text: "Contexto de treino (pode estar vazio):\n" + trainingContext + "\n\nPergunta: " + message }] }
    ];
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(env.GEMINI_MODEL) + ":generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY);
    const aiResponse = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] }, contents,
        generationConfig: { temperature: 0.5, maxOutputTokens: 1000 }
      })
    });
    const result = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) return json({ error: aiResponse.status === 429 ? "Limite gratuito da IA atingido. Tente mais tarde." : "Não foi possível consultar a IA." }, 502, headers);
    const answer = result.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!answer) return json({ error: "A IA não retornou uma resposta." }, 502, headers);
    return json({ answer }, 200, headers);
  }
};
