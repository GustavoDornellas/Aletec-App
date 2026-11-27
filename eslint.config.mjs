import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next";

export default defineConfig([
  globalIgnores([".agents/**", ".next/**", "node_modules/**", ".taste-skill/**"]),
  {
    extends: [...next],
  },
]);
