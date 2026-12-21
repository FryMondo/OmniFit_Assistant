jest.mock('dotenv', () => ({
  __esModule: true,
  default: { config: jest.fn() },
  config: jest.fn(),
}));

const ENV_KEYS = [
  'PORT',
  'NODE_ENV',
  'CORS_ORIGIN',
  'TRUST_PROXY',
  'GEMINI_MODEL',
  'DEMO_MODE',
  'ALLOW_DEMO_SEED',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GEMINI_API_KEY',
  'CALORIE_NINJAS_KEY',
] as const;

describe('env.config', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }
    Object.assign(process.env, originalEnv);
  });

  function setRequiredEnv() {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-service-role-key';
    process.env.GEMINI_API_KEY = 'dummy-gemini-key';
    process.env.CALORIE_NINJAS_KEY = 'dummy-calorie-ninjas-key';
  }

  it('throws fail-fast error when all required environment variables are missing', async () => {
    await expect(import('../../src/config/env')).rejects.toThrow(
      /Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, CALORIE_NINJAS_KEY/
    );
  });

  it('throws fail-fast error when a required variable is whitespace-only', async () => {
    setRequiredEnv();
    process.env.CALORIE_NINJAS_KEY = '   ';

    await expect(import('../../src/config/env')).rejects.toThrow(
      /Missing required environment variables: CALORIE_NINJAS_KEY/
    );
  });

  it('loads valid required variables with defaults and freezes config', async () => {
    setRequiredEnv();

    const { env } = await import('../../src/config/env');

    expect(env).toEqual({
      PORT: 5000,
      NODE_ENV: 'development',
      CORS_ORIGIN: 'http://localhost:5173',
      TRUST_PROXY: 1,
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
      DEMO_MODE: false,
      ALLOW_DEMO_SEED: false,
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'dummy-service-role-key',
      GEMINI_API_KEY: 'dummy-gemini-key',
      CALORIE_NINJAS_KEY: 'dummy-calorie-ninjas-key',
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('parses custom PORT, NODE_ENV, CORS_ORIGIN, TRUST_PROXY, GEMINI_MODEL, and demo flags', async () => {
    setRequiredEnv();
    process.env.PORT = '8080';
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = '  https://app.example.com, http://localhost:5173  ';
    process.env.TRUST_PROXY = '2';
    process.env.GEMINI_MODEL = '  gemini-2.5-pro  ';
    process.env.DEMO_MODE = 'true';
    process.env.ALLOW_DEMO_SEED = 'TRUE';

    const { env } = await import('../../src/config/env');

    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('test');
    expect(env.CORS_ORIGIN).toBe('https://app.example.com, http://localhost:5173');
    expect(env.TRUST_PROXY).toBe(2);
    expect(env.GEMINI_MODEL).toBe('gemini-2.5-pro');
    expect(env.DEMO_MODE).toBe(true);
    expect(env.ALLOW_DEMO_SEED).toBe(true);
  });

  it('allows TRUST_PROXY=0', async () => {
    setRequiredEnv();
    process.env.TRUST_PROXY = '0';

    const { env } = await import('../../src/config/env');
    expect(env.TRUST_PROXY).toBe(0);
  });

  it.each(['abc', '0', '70000', '5000.5'])(
    'throws on invalid PORT value "%s"',
    async (invalidPort) => {
      setRequiredEnv();
      process.env.PORT = invalidPort;

      await expect(import('../../src/config/env')).rejects.toThrow(/Invalid PORT/);
    }
  );

  it.each(['-1', 'abc', '1.5'])(
    'throws on invalid TRUST_PROXY value "%s"',
    async (invalidTrustProxy) => {
      setRequiredEnv();
      process.env.TRUST_PROXY = invalidTrustProxy;

      await expect(import('../../src/config/env')).rejects.toThrow(/Invalid TRUST_PROXY/);
    }
  );

  it('throws on invalid NODE_ENV value', async () => {
    setRequiredEnv();
    process.env.NODE_ENV = 'staging';

    await expect(import('../../src/config/env')).rejects.toThrow(/Invalid NODE_ENV/);
  });

  it('throws on invalid DEMO_MODE value', async () => {
    setRequiredEnv();
    process.env.DEMO_MODE = 'yes';

    await expect(import('../../src/config/env')).rejects.toThrow(/Invalid DEMO_MODE/);
  });
});
