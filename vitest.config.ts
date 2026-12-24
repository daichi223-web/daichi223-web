import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // 先生の台詞など大きいファイルを読むテストが、ほかの作業と重なっても時間切れにならないようにする（既定は5秒）
    testTimeout: 30_000,
    // テストは架空の接続先で動かす。手元の .env.local に本番の値があっても、本番の DB へは行かない
    env: { VITE_SUPABASE_URL: "http://127.0.0.1:9", VITE_SUPABASE_ANON_KEY: "dummy-key-for-test" },
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
});
