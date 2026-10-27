// ESLint: catches real bugs (undefined names, duplicate keys, unreachable code). Style is left to the style lint.
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'files/**', 'node_modules/**'] },
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser } },
    rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-redeclare': 'error', 'no-const-assign': 'error' },
  },
];
