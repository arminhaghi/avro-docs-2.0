import js from "@eslint/js";
import eslintReact from "@eslint-react/eslint-plugin";
import stylistic from "@stylistic/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import { importX } from "eslint-plugin-import-x";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
    globalIgnores(["build/", "coverage/", "dist/"]),
    js.configs.recommended,
    tseslint.configs.recommended,
    {
        files: ["src/**/*.{ts,tsx}"],
        extends: [eslintReact.configs["recommended-typescript"]],
        languageOptions: {
            globals: globals.browser,
        },
        rules: {
            // Parts of a type label have nothing but their position to identify them.
            "@eslint-react/no-array-index-key": "off",
        },
    },
    {
        files: ["bin/**/*.ts", "*.{js,ts}"],
        languageOptions: {
            globals: globals.node,
        },
    },
    {
        plugins: {
            "@stylistic": stylistic,
            "import-x": importX,
        },
        rules: {
            "@stylistic/brace-style": ["error", "1tbs"],
            "@stylistic/comma-dangle": ["warn", "always-multiline"],
            "@stylistic/eol-last": ["error", "always"],
            "@stylistic/indent": ["error", 4, { "SwitchCase": 0 }],
            // Spaces inside curly braces, as object-curly-spacing did before this rule replaced it.
            "@stylistic/list-style": ["error", {
                "singleLine": { "spacing": "always" },
                "overrides": { "()": "off", "[]": "off", "<>": "off" },
            }],
            "@stylistic/no-mixed-spaces-and-tabs": "error",
            "@stylistic/no-tabs": "error",
            "@stylistic/quotes": ["error", "double"],
            "@stylistic/semi": "error",
            "curly": ["error", "all"],
            "eqeqeq": "error",
            "import-x/order": ["error", {
                "groups": ["builtin", "external", "parent", "sibling", "index"],
                "alphabetize": {
                    "order": "asc",
                },
            }],
            "no-extend-native": "error",
            "@typescript-eslint/ban-ts-comment": "off",
            "@typescript-eslint/no-explicit-any": "off",
        },
    },
);
