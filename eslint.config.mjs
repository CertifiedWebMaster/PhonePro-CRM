import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'server.ts', '*.js', '*.ts'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
