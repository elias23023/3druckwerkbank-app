// Vorschlag für <repo>/eslint.config.js (ESLint 10, flache Konfiguration).
// Klein gehalten: nur Regeln, die Fehler finden oder eine Regel aus CLAUDE.md festhalten. Keine Stilregeln.
// Geprüft wird nur, was ausgeliefert wird: src, server, vite.config.ts. Die Skripte unter scripts/ bleiben draußen
// (Code für page.evaluate kennt dort Namen der Seite; die Probe meldete 50 falsche "no-undef").
//
// Dazu in package.json (devDependencies): eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, globals
// und das Skript  "lint": "eslint src server vite.config.ts"
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist/**', 'server/public/**', 'server/node_modules/**', 'node_modules/**', 'reference/**', 'public/**', 'docs/**', 'assets-src/**', 'scripts/**',
    'src/wasser/wasser-skript.js'] },   // Kopie der Vorlage, wird nicht von Hand geändert

  // Oberfläche: TypeScript und React
  {
    files: ['src/**/*.{ts,tsx}', 'vite.config.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    linterOptions: { reportUnusedDisableDirectives: 'warn' },
    rules: {
      // Die zwei klassischen Hook-Regeln. Im Quelltext stehen schon 17 Ausnahmen für exhaustive-deps, bisher ohne Wirkung.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // CLAUDE.md: "Komponenten nie innerhalb einer Komponente anlegen" (die App rendert jede Sekunde neu)
      'react-hooks/static-components': 'error',
      // tsc prüft das schon (noUnusedLocals, noUnusedParameters)
      '@typescript-eslint/no-unused-vars': 'off',
      // leere catch-Blöcke sind hier oft Absicht (localStorage), müssen dann aber einen Kommentar tragen
      'no-empty': ['error', { allowEmptyCatch: false }],
      // Geschmack, kein Fehler (Probe: 3 Treffer in src): bleibt aus
      'no-useless-assignment': 'off', 'preserve-caught-error': 'off',
      // CLAUDE.md: eine versteckte Datei-Eingabe trägt `datei-leise` statt `hidden`
      'no-restricted-syntax': ['error',
        { selector: "JSXOpeningElement[name.name='input']:has(JSXAttribute[name.name='type'][value.value='file']):has(JSXAttribute[name.name='hidden'])", message: 'Datei-Eingabe: className="datei-leise" statt hidden (CLAUDE.md, Wasser-Look).' }],
    },
  },

  // Server: Node, reines JavaScript (wird von tsc nicht geprüft)
  {
    files: ['server/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node }, ecmaVersion: 2024, sourceType: 'module' },
    rules: { 'no-empty': ['error', { allowEmptyCatch: false }], 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      // Geschmack (4 Treffer) und eine gewollte Stelle (server/files.js:90 säubert Dateinamen von Steuerzeichen): bleiben aus
      'no-useless-assignment': 'off', 'no-control-regex': 'off' },
  },
);
