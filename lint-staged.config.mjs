// Check only: never rewrite files or stage fixes during a commit.
export default {
  '*.{ts,tsx,mts,cts,js,mjs,cjs,vue}': ['eslint --max-warnings 0', 'oxfmt --check'],
  '*.{css,html,json,jsonc,yml,yaml}': ['oxfmt --check'],
  // Configuration changes can affect unchanged files, so check the whole project.
  '{eslint.config.mjs,lint-staged.config.mjs,.oxfmtrc.json,tsconfig*.json,package.json,package-lock.json,vite.config.ts,check-staged-quality.mjs,pre-commit}':
    ['node scripts/check-staged-quality.mjs'],
};
