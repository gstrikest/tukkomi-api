export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "https://gstrikest.github.io",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    // ランキング取得（GET /ranking?lang=ja）
    if (request.method === "GET" && url.pathname === "/ranking") {
      const lang = url.searchParams.get("lang") || "ja";
      const { results } = await env.DB.prepare(
        "SELECT nickname, score, created_at FROM scores WHERE lang = ? ORDER BY score DESC, id ASC LIMIT 10"
      ).bind(lang).all();

      return new Response(JSON.stringify({ ranking: results }), {
        headers: corsHeaders,
      });
    }

    // スコア送信（POST /score）
    if (request.method === "POST" && url.pathname === "/score") {
      try {
        const body = await request.json();
        const lang = String(body.lang || "ja").slice(0, 5);
        const nickname = String(body.nickname || "").trim().slice(0, 12);
        const score = Number(body.score);

        if (!nickname || !Number.isInteger(score) || score < 0 || score > 500) {
          return new Response(JSON.stringify({ error: "Invalid input" }), {
            status: 400,
            headers: corsHeaders,
          });
        }

        // スコア保存
        await env.DB.prepare(
          "INSERT INTO scores (lang, nickname, score) VALUES (?, ?, ?)"
        ).bind(lang, nickname, score).run();

        // 自分の順位を計算（自分より高スコアの人数 + 1）
        const rankRow = await env.DB.prepare(
          "SELECT COUNT(*) + 1 AS rank FROM scores WHERE lang = ? AND score > ?"
        ).bind(lang, score).first();

        // その言語の総登録数
        const totalRow = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM scores WHERE lang = ?"
        ).bind(lang).first();

        // 送信後の最新TOP10を返す
        const { results } = await env.DB.prepare(
          "SELECT nickname, score, created_at FROM scores WHERE lang = ? ORDER BY score DESC, id ASC LIMIT 10"
        ).bind(lang).all();

        return new Response(JSON.stringify({
          ok: true,
          rank: rankRow ? rankRow.rank : 1,
          total: totalRow ? totalRow.total : 1,
          ranking: results
        }), {
          headers: corsHeaders,
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: "Server error" }), {
          status: 500,
          headers: corsHeaders,
        });
      }
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: corsHeaders,
    });
  },
};
