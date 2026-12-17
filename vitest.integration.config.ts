import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const testEnv = loadEnv("test", process.cwd(), "");
  const modeEnv = loadEnv(mode, process.cwd(), "");
  Object.assign(process.env, testEnv, modeEnv);

  return {
    test: {
      environment: "node",
      include: ["tests/integration/**/*.spec.ts"],
      testTimeout: 30_000,
    },
  };
});
