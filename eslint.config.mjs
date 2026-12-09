// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    name: 'piano-practice/excludes',
    ignores: [
      '.git/**',
      '.agents/**',
      '.husky/_/**',
      'node_modules/**',
      'dist/**',
      'dist-ssr/**',
      'release/**',
      'release-assets/**',
      'src-tauri/target/**',
      'src-tauri/gen/**',
      'test-results/**',
      'playwright-report/**',
      '.smell-check/**',
    ],
  },
  js.configs.recommended,
  // JS tooling has no TS project. Keep type-aware rules on TS and Vue files.
  ...tseslint.configs.recommendedTypeChecked.map((config) =>
    config.name === 'typescript-eslint/recommended-type-checked'
      ? { ...config, files: ['**/*.{ts,tsx,mts,cts,vue}'] }
      : config,
  ),
  ...pluginVue.configs['flat/recommended'],
  {
    name: 'piano-practice/typed-project',
    files: ['**/*.{ts,tsx,mts,cts,vue}'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.lint.json',
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.vue'],
      },
    },
  },
  {
    name: 'piano-practice/vue-typed-script',
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    name: 'piano-practice/browser-globals',
    files: ['src/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    name: 'piano-practice/node-globals',
    files: ['scripts/**/*.{js,mjs,cjs}', 'tests/**/*.mjs', '*.{js,mjs,cjs,ts,mts,cts}'],
    languageOptions: { globals: globals.node },
  },
  {
    name: 'piano-practice/browser-tests',
    files: ['tests/browser/**/*.mjs'],
    languageOptions: { globals: globals.browser },
  },
  {
    name: 'piano-practice/core-boundary',
    files: ['src/practice/**/*.ts', 'src/theory/**/*.ts', 'src/exercises/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@tauri-apps/*', '**/input/**', '**/composables/**', 'vue'] },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator'],
    },
  },
  {
    name: 'piano-practice/rules',
    files: ['**/*.{ts,tsx,mts,cts,vue}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test'] }],
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Oxfmt owns formatting; disable conflicting ESLint rules last.
  eslintConfigPrettier,
);
