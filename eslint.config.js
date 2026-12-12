import js from "@eslint/js";
import globals from "globals";
import hooks from "eslint-plugin-react-hooks";

export default [
  { ignores: ["dist/**", "coverage/**", ".code0/**"] },
  js.configs.recommended,
  {
    files: ["*.js", "server/**/*.js", "tests/**/*.js", "checks/**/*.js"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["client/**/*.{js,jsx}", "tests/**/*.jsx"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": hooks },
    rules: {
      ...hooks.configs.recommended.rules,
      "no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z]" }],
    },
  },
];
