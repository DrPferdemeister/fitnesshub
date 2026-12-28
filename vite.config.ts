import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { Buffer } from "node:buffer";

// Vite exposes VITE_* values in the public build. Reject server-only keys before bundling.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const base = (process.env.VITE_BASE_PATH || env.VITE_BASE_PATH || "/").trim();
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(base))
    throw new Error(
      "VITE_BASE_PATH must be an absolute path with a trailing slash.",
    );
  const projectUrl=(env.VITE_SUPABASE_URL||"").trim();
  if (projectUrl) {
    let safe=false;
    try {
      const u=new URL(projectUrl);
      safe=(u.protocol==="https:"||(u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)))&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname==="/"||u.pathname==="");
    } catch {}
    if(!safe) throw new Error("VITE_SUPABASE_URL must be the public Supabase project origin, without credentials or paths.");
  }
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || "").trim();
  if (key) {
    let safe = key.startsWith("sb_publishable_") && key.length > 20;
    if (!safe) {
      try {
        safe =
          JSON.parse(
            Buffer.from(key.split(".")[1], "base64url").toString("utf8"),
          ).role === "anon";
      } catch {}
    }
    if (!safe)
      throw new Error(
        "Only a Supabase publishable or legacy anon key is allowed in the frontend. Never use a secret or service_role key.",
      );
  }
  return {
    plugins: [
      react(),
      {
        name: "fitnesshub-content-security-policy",
        apply: "build",
        transformIndexHtml() {
          const connect = projectUrl ? " " + new URL(projectUrl).origin : "";
          const policy = [
            "default-src 'none'", "script-src 'self'",
            // Existing dynamic visual styles use style attributes, not inline scripts.
            "style-src 'self' 'unsafe-inline'", "style-src-elem 'self'",
            "img-src 'self' data:", "font-src 'self'", "connect-src 'self'" + connect,
            "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
            "base-uri 'none'", "form-action 'self'", "frame-src 'none'",
          ].join("; ");
          return [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }];
        },
      },
    ],
    base,
    build: {
      rollupOptions: {
        output: { manualChunks: { supabase: ["@supabase/supabase-js"] } },
      },
    },
  };
});
