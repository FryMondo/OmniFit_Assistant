import request from 'supertest';

const mockGetUser = jest.fn();
const mockFrom = jest.fn();

jest.mock('../../src/config/env', () => ({
  env: {
    PORT: 5000,
    NODE_ENV: 'test',
    CORS_ORIGIN: 'http://localhost:5173',
    TRUST_PROXY: 1,
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
    DEMO_MODE: false,
    ALLOW_DEMO_SEED: false,
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'dummy-service-role-key',
    GEMINI_API_KEY: 'dummy-gemini-key',
    CALORIE_NINJAS_KEY: 'dummy-calorie-ninjas-key',
  },
}));

jest.mock('../../src/config/supabase', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: jest.fn(),
  },
  createEphemeralSupabaseClient: jest.fn(),
}));

jest.mock('../../src/config/gemini.config', () => ({
  nutritionModel: { generateContent: jest.fn() },
  fitnessModel: { generateContent: jest.fn() },
  fitnessVoiceModel: { generateContent: jest.fn() },
}));

import { app } from '../../src/app';

describe('app security & core HTTP routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /health/live returns 200 with ok status and uptime', async () => {
    const res = await request(app).get('/health/live');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('GET /api/meta returns public demoMode flag with no-store cache header', async () => {
    const res = await request(app).get('/api/meta');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ demoMode: false });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 404 JSON for an unknown route', async () => {
    const res = await request(app).get('/api/non-existent-endpoint');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Маршрут не знайдено' });
  });

  it('returns 401 when accessing protected routes without Authorization header', async () => {
    const profileRes = await request(app).get('/api/profiles/user-1');
    expect(profileRes.status).toBe(401);
    expect(profileRes.body).toEqual({ error: 'Необхідна авторизація' });

    const workoutsRes = await request(app).get('/api/workouts/athlete/user-1');
    expect(workoutsRes.status).toBe(401);
    expect(workoutsRes.body).toEqual({ error: 'Необхідна авторизація' });
  });

  it('POST /api/auth/register returns 400 when body is incomplete', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'athlete@example.com' });

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
  });

  describe('PUT /api/profiles/:id role escalation protection', () => {
    function setupAuthenticatedProfileMocks() {
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'user-1', email: 'athlete@example.com' } },
        error: null,
      });

      const updateSpy = jest.fn();

      mockFrom.mockImplementation((table: string) => {
        if (table !== 'profiles') {
          throw new Error(`Unexpected table queried: ${table}`);
        }

        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'user-1', role: 'athlete' },
                error: null,
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            updateSpy(payload);
            return {
              eq: jest.fn().mockReturnValue({
                select: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: 'user-1',
                      username: 'athlete_one',
                      role: 'athlete',
                      first_name: payload.first_name ?? 'Ivan',
                      last_name: payload.last_name ?? 'Petrenko',
                      created_at: '2026-01-01T00:00:00.000Z',
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
        };
      });

      return { updateSpy };
    }

    it('rejects update with 400 when only forbidden role field is provided', async () => {
      const { updateSpy } = setupAuthenticatedProfileMocks();

      const res = await request(app)
        .put('/api/profiles/user-1')
        .set('Authorization', 'Bearer valid-token')
        .send({ role: 'manager' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Не передано дозволених полів для оновлення' });
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('strips role field while allowing valid profile updates', async () => {
      const { updateSpy } = setupAuthenticatedProfileMocks();

      const res = await request(app)
        .put('/api/profiles/user-1')
        .set('Authorization', 'Bearer valid-token')
        .send({ first_name: 'Oleg', role: 'manager' });

      expect(res.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(updateSpy).toHaveBeenCalledWith({ first_name: 'Oleg' });
      expect(res.body.role).toBe('athlete');
      expect(res.body.first_name).toBe('Oleg');
    });

    it('forbids updating another user profile with 403', async () => {
      const { updateSpy } = setupAuthenticatedProfileMocks();

      const res = await request(app)
        .put('/api/profiles/other-user')
        .set('Authorization', 'Bearer valid-token')
        .send({ first_name: 'Hacker' });

      expect(res.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
