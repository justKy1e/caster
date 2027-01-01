import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  { ignores: ["dist/**", "assets/raw/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["tests/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        HTMLCanvasElement: "readonly",
        process: "readonly",
        document: "readonly",
        performance: "readonly",
      },
    },
  },
];
