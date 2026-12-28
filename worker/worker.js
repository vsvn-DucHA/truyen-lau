import { DurableObject } from "cloudflare:workers";

// Trạm trung chuyển lệnh điều khiển từ xa. Ngủ (hibernate) giữa hai lệnh mà WebSocket vẫn mở.
export class Remote extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    // Trang chương lưu link chương tiếp; phím tắt "mở tab mới" đọc lại link đó.
    if (path === "/_remote/pos") {
      const { next } = await request.json().catch(() => ({}));
      const ok = typeof next === "string" && /^https?:\/\//.test(next);
      await this.ctx.storage.put("next", ok ? next : null);
      return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
    }
    if (path === "/_remote/open") {
      const url = (await this.ctx.storage.get("next")) ?? null;
      const message = url ? "Mở chương tiếp" : "Chưa có chương tiếp";
      return Response.json({ url, message });
    }
    if (request.headers.get("Upgrade") === "websocket") {
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      return new Response(null, {
        status: 101,
        webSocket: client,
        headers: { "Sec-WebSocket-Protocol": "remote" },
      });
    }
    let listeners = 0;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send("next");
        listeners++;
      } catch {}
    }
    const message = listeners ? "Đã gửi lệnh" : "Không có máy nào đang nghe";
    return Response.json({ listeners, message });
  }

  webSocketClose(ws) {
    try {
      ws.close(1000);
    } catch {}
  }
}

// WebSocket trình duyệt không gắn được header: khoá đi trong Sec-WebSocket-Protocol
// dạng "remote, <base64url của khoá>".
function keyFromProtocol(request) {
  const encoded = request.headers.get("Sec-WebSocket-Protocol")?.split(",")[1]?.trim();
  if (!encoded) return null;
  try {
    const bin = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "x-api-key, Content-Type",
      "Access-Control-Max-Age": "7200",
    };

    // 1. PREFLIGHT
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const keyInR2 = url.pathname.slice(1);

    // 2. AUTH
    const apiKey =
      keyInR2 === "_remote/ws" ? keyFromProtocol(request) : request.headers.get("x-api-key");
    const secretKey = await env.KV.get("SECRET_KEY");

    if (apiKey !== secretKey) {
      return new Response("Unauthorized", {
        status: 401,
        headers: corsHeaders,
      });
    }

    if (!keyInR2) {
      return new Response("Ready", { headers: corsHeaders });
    }

    // 3. ĐIỀU KHIỂN TỪ XA
    const isListen = keyInR2 === "_remote/ws" && request.headers.get("Upgrade") === "websocket";
    const isNext = keyInR2 === "_remote/next" && request.method === "POST";
    const isPos = keyInR2 === "_remote/pos" && request.method === "POST";
    const isOpen = keyInR2 === "_remote/open";
    if (isListen || isNext || isPos || isOpen) {
      // Mỗi trình duyệt một phòng: mã UUID vĩnh viễn trong localStorage, gửi qua ?phong=
      const room = url.searchParams.get("phong") ?? "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(room)) {
        return new Response("Thiếu hoặc sai mã phòng", { status: 400, headers: corsHeaders });
      }
      return env.REMOTE.get(env.REMOTE.idFromName(room.toLowerCase())).fetch(request);
    }

    // 4. TRUY CẬP TRỰC TIẾP R2 (không cache)
    try {
      const object = await env.bucket.get(keyInR2);

      if (object === null) {
        return new Response("Object Not Found", {
          status: 404,
          headers: corsHeaders,
        });
      }

      const headers = new Headers(corsHeaders);
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);

      // Tùy chọn: Có thể thêm header báo không cache
      headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

      return new Response(object.body, { headers });
    } catch (e) {
      console.error(e);
      return new Response("Internal Error", {
        status: 500,
        headers: corsHeaders,
      });
    }
  },
};
