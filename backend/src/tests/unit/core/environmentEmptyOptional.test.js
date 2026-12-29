const { spawnSync } = require('child_process');
const path = require('path');

describe('environment optional empty values', () => {
  it('starts config validation when optional AI keys are blank', () => {
    const env = {
      ...process.env,
      NODE_ENV: 'development',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_KEY: 'service-key',
      JWT_SECRET: 'ReplaceThisWithALongRandomSecretValue1!DoNotUseInProductionEnvXX',
      SESSION_SECRET: 'replace-with-a-32-char-minimum-secret',
      STRIPE_SECRET_KEY: 'sk_test_replace_me',
      STRIPE_WEBHOOK_SECRET: 'whsec_replace_me',
      STRIPE_PUBLISHABLE_KEY: 'pk_test_replace_me',
      GEMINI_API_KEY: '',
      AI_RENDER_SERVICE_URL: '',
      AI_RENDER_API_KEY: '',
      BACKGROUND_REMOVAL_API_URL: '',
      REMOVEBG_API_KEY: ''
    };

    const result = spawnSync(
      process.execPath,
      ['-e', "require('./src/config/environment'); console.log('CONFIG_OK')"],
      {
        cwd: path.resolve(__dirname, '../../../..'),
        env,
        encoding: 'utf8'
      }
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('CONFIG_OK');
  });
});
