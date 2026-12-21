import request from 'supertest';

const mockGetUser = jest.fn();
const mockFrom = jest.fn();
const mockRpc = jest.fn();
const mockNutritionGenerate = jest.fn();
const mockFitnessVoiceGenerate = jest.fn();
const mockFitnessGenerate = jest.fn();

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
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
  createEphemeralSupabaseClient: jest.fn(),
}));

jest.mock('../../src/config/gemini.config', () => ({
  nutritionModel: { generateContent: (...args: unknown[]) => mockNutritionGenerate(...args) },
  fitnessModel: { generateContent: (...args: unknown[]) => mockFitnessGenerate(...args) },
  fitnessVoiceModel: { generateContent: (...args: unknown[]) => mockFitnessVoiceGenerate(...args) },
}));

import { app } from '../../src/app';

interface FakeUser {
  id: string;
  role: 'athlete' | 'coach' | 'manager';
  email: string;
}

const USERS: Record<string, FakeUser> = {
  'tok-athlete': { id: 'athlete-1', role: 'athlete', email: 'a1@example.com' },
  'tok-athlete-2': { id: 'athlete-2', role: 'athlete', email: 'a2@example.com' },
  'tok-coach': { id: 'coach-1', role: 'coach', email: 'c1@example.com' },
  'tok-manager': { id: 'manager-1', role: 'manager', email: 'm1@example.com' },
  'tok-other-manager': { id: 'manager-2', role: 'manager', email: 'm2@example.com' },
};

function setupAuth() {
  mockGetUser.mockImplementation(async (token: string) => {
    const user = USERS[token];
    if (!user) {
      return { data: { user: null }, error: new Error('Invalid token') };
    }
    return { data: { user: { id: user.id, email: user.email } }, error: null };
  });
}

function makeProfileQuery(id: string) {
  const found = Object.values(USERS).find((u) => u.id === id);
  return {
    data: found ? { id: found.id, role: found.role } : null,
    error: found ? null : { message: 'not found' },
  };
}

describe('RBAC, IDOR, mass-assignment, and AI guard security tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupAuth();
    mockRpc.mockResolvedValue({ error: null });
  });

  describe('/api/relations RBAC', () => {
    function mockRelationsTable(options: {
      relationRow?: Record<string, unknown> | null;
      insertSpy?: jest.Mock;
      updateSpy?: jest.Mock;
      deleteSpy?: jest.Mock;
    }) {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }

        if (table === 'coach_athlete_relations') {
          return {
            insert: (rows: Record<string, unknown>[]) => {
              options.insertSpy?.(rows);
              return {
                select: () => ({
                  single: async () => ({ data: { id: 'rel-new', ...rows[0] }, error: null }),
                }),
              };
            },
            select: () => ({
              eq: () => ({
                single: async () =>
                  options.relationRow
                    ? { data: options.relationRow, error: null }
                    : { data: null, error: { code: 'PGRST116', message: 'not found' } },
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              options.updateSpy?.(payload);
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({
                      data: { ...(options.relationRow ?? {}), ...payload },
                      error: null,
                    }),
                  }),
                }),
              };
            },
            delete: () => ({
              eq: async (col: string, val: string) => {
                options.deleteSpy?.(col, val);
                return { error: null };
              },
            }),
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      });
    }

    it('rejects self-relation with 400', async () => {
      mockRelationsTable({});
      const res = await request(app)
        .post('/api/relations')
        .set('Authorization', 'Bearer tok-coach')
        .send({ coach_id: 'coach-1', athlete_id: 'coach-1' });

      expect(res.status).toBe(400);
    });

    it('rejects creating relation without being coach or athlete with 403', async () => {
      mockRelationsTable({});
      const res = await request(app)
        .post('/api/relations')
        .set('Authorization', 'Bearer tok-athlete-2')
        .send({ coach_id: 'coach-1', athlete_id: 'athlete-1' });

      expect(res.status).toBe(403);
    });

    it('forces status=pending and initiated_by=req.user.id on POST', async () => {
      const insertSpy = jest.fn();
      mockRelationsTable({ insertSpy });

      const res = await request(app)
        .post('/api/relations')
        .set('Authorization', 'Bearer tok-coach')
        .send({ coach_id: 'coach-1', athlete_id: 'athlete-1', status: 'active', initiated_by: 'athlete-1' });

      expect(res.status).toBe(201);
      expect(insertSpy).toHaveBeenCalledWith([
        {
          coach_id: 'coach-1',
          athlete_id: 'athlete-1',
          status: 'pending',
          initiated_by: 'coach-1',
        },
      ]);
    });

    it('forbids reading another coach or athlete relations with 403', async () => {
      mockRelationsTable({});
      const coachRes = await request(app)
        .get('/api/relations/coach/coach-1')
        .set('Authorization', 'Bearer tok-athlete');
      expect(coachRes.status).toBe(403);

      const athleteRes = await request(app)
        .get('/api/relations/athlete/athlete-1')
        .set('Authorization', 'Bearer tok-coach');
      expect(athleteRes.status).toBe(403);
    });

    it('forbids initiator from approving their own relation request with 403', async () => {
      const updateSpy = jest.fn();
      mockRelationsTable({
        relationRow: {
          id: 'rel-1',
          coach_id: 'coach-1',
          athlete_id: 'athlete-1',
          status: 'pending',
          initiated_by: 'coach-1',
        },
        updateSpy,
      });

      const res = await request(app)
        .patch('/api/relations/rel-1/status')
        .set('Authorization', 'Bearer tok-coach')
        .send({ status: 'active' });

      expect(res.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('forbids approving legacy relation missing initiated_by with 403', async () => {
      const updateSpy = jest.fn();
      mockRelationsTable({
        relationRow: {
          id: 'rel-legacy',
          coach_id: 'coach-1',
          athlete_id: 'athlete-1',
          status: 'pending',
          initiated_by: null,
        },
        updateSpy,
      });

      const res = await request(app)
        .patch('/api/relations/rel-legacy/status')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ status: 'active' });

      expect(res.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('allows recipient to approve pending request and forbids non-participant delete', async () => {
      const updateSpy = jest.fn();
      const deleteSpy = jest.fn();
      mockRelationsTable({
        relationRow: {
          id: 'rel-1',
          coach_id: 'coach-1',
          athlete_id: 'athlete-1',
          status: 'pending',
          initiated_by: 'coach-1',
        },
        updateSpy,
        deleteSpy,
      });

      const approveRes = await request(app)
        .patch('/api/relations/rel-1/status')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ status: 'active' });
      expect(approveRes.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledWith({ status: 'active' });

      const nonParticipantDel = await request(app)
        .delete('/api/relations/rel-1')
        .set('Authorization', 'Bearer tok-athlete-2');
      expect(nonParticipantDel.status).toBe(403);
      expect(deleteSpy).not.toHaveBeenCalled();

      const participantDel = await request(app)
        .delete('/api/relations/rel-1')
        .set('Authorization', 'Bearer tok-athlete');
      expect(participantDel.status).toBe(200);
      expect(deleteSpy).toHaveBeenCalledWith('id', 'rel-1');
    });
  });

  describe('/api/memberships RBAC', () => {
    const gymRow = { id: 'gym-1', manager_id: 'manager-1', name: 'Arena' };
    const allMembers = [
      { id: 'm-1', gym_id: 'gym-1', user_id: 'coach-1', user_type: 'staff', status: 'active' },
      { id: 'm-2', gym_id: 'gym-1', user_id: 'athlete-1', user_type: 'client', status: 'pending' },
    ];

    function mockMembershipTables(options: {
      membershipRow?: Record<string, unknown> | null;
      insertSpy?: jest.Mock;
      updateSpy?: jest.Mock;
      deleteSpy?: jest.Mock;
    }) {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }

        if (table === 'gyms') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () =>
                  val === 'gym-1'
                    ? { data: gymRow, error: null }
                    : { data: null, error: { code: 'PGRST116', message: 'not found' } },
              }),
            }),
          };
        }

        if (table === 'gym_memberships') {
          return {
            insert: (rows: Record<string, unknown>[]) => {
              options.insertSpy?.(rows);
              return {
                select: () => ({
                  single: async () => ({ data: { id: 'm-new', ...rows[0] }, error: null }),
                }),
              };
            },
            select: () => {
              const chain = {
                eq: (col1: string, val1: string) => {
                  const singleFn = async () =>
                    options.membershipRow
                      ? { data: options.membershipRow, error: null }
                      : { data: null, error: { code: 'PGRST116', message: 'not found' } };

                  return {
                    single: singleFn,
                    then: (resolve: (val: unknown) => unknown) =>
                      resolve({
                        data: col1 === 'gym_id' && val1 === 'gym-1' ? allMembers : [],
                        error: null,
                      }),
                    eq: (col2: string, val2: string) => ({
                      eq: (col3: string, val3: string) => ({
                        then: (resolve: (val: unknown) => unknown) =>
                          resolve({
                            data: allMembers.filter(
                              (m) =>
                                m[col1 as keyof typeof m] === val1 &&
                                m[col2 as keyof typeof m] === val2 &&
                                m[col3 as keyof typeof m] === val3
                            ),
                            error: null,
                          }),
                      }),
                    }),
                  };
                },
              };
              return chain;
            },
            update: (payload: Record<string, unknown>) => {
              options.updateSpy?.(payload);
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({
                      data: { ...(options.membershipRow ?? {}), ...payload },
                      error: null,
                    }),
                  }),
                }),
              };
            },
            delete: () => ({
              eq: async (col: string, val: string) => {
                options.deleteSpy?.(col, val);
                return { error: null };
              },
            }),
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      });
    }

    it('forbids non-owner from applying on behalf of another user with 403', async () => {
      mockMembershipTables({});
      const res = await request(app)
        .post('/api/memberships')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ gym_id: 'gym-1', user_id: 'athlete-2', user_type: 'client' });

      expect(res.status).toBe(403);
    });

    it('forbids athlete from applying as staff with 403', async () => {
      mockMembershipTables({});
      const res = await request(app)
        .post('/api/memberships')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ gym_id: 'gym-1', user_id: 'athlete-1', user_type: 'staff', status: 'active' });

      expect(res.status).toBe(403);
    });

    it('forces pending status when non-owner tries to self-activate', async () => {
      const insertSpy = jest.fn();
      mockMembershipTables({ insertSpy });

      const res = await request(app)
        .post('/api/memberships')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ gym_id: 'gym-1', user_id: 'athlete-1', user_type: 'client', status: 'active' });

      expect(res.status).toBe(201);
      expect(insertSpy).toHaveBeenCalledWith([
        {
          gym_id: 'gym-1',
          user_id: 'athlete-1',
          user_type: 'client',
          status: 'pending',
        },
      ]);
    });

    it('forbids reading another user memberships and non-owner requests endpoint', async () => {
      mockMembershipTables({});
      const userRes = await request(app)
        .get('/api/memberships/user/athlete-2')
        .set('Authorization', 'Bearer tok-athlete');
      expect(userRes.status).toBe(403);

      const reqsRes = await request(app)
        .get('/api/memberships/gym/gym-1/requests')
        .set('Authorization', 'Bearer tok-other-manager');
      expect(reqsRes.status).toBe(403);
    });

    it('returns only active staff to non-owners and full list to owning manager on GET /gym/:gymId', async () => {
      mockMembershipTables({});
      const athleteRes = await request(app)
        .get('/api/memberships/gym/gym-1')
        .set('Authorization', 'Bearer tok-athlete');
      expect(athleteRes.status).toBe(200);
      expect(athleteRes.body).toEqual([allMembers[0]]);

      const ownerRes = await request(app)
        .get('/api/memberships/gym/gym-1')
        .set('Authorization', 'Bearer tok-manager');
      expect(ownerRes.status).toBe(200);
      expect(ownerRes.body).toEqual(allMembers);
    });

    it('restricts PATCH status/type to owning manager and DELETE to self or owning manager', async () => {
      const updateSpy = jest.fn();
      const deleteSpy = jest.fn();
      mockMembershipTables({
        membershipRow: allMembers[1],
        updateSpy,
        deleteSpy,
      });

      expect(
        (
          await request(app)
            .patch('/api/memberships/m-2/status')
            .set('Authorization', 'Bearer tok-athlete')
            .send({ status: 'active' })
        ).status
      ).toBe(403);

      expect(
        (
          await request(app)
            .patch('/api/memberships/m-2/type')
            .set('Authorization', 'Bearer tok-other-manager')
            .send({ user_type: 'staff' })
        ).status
      ).toBe(403);

      expect(updateSpy).not.toHaveBeenCalled();

      expect(
        (
          await request(app)
            .patch('/api/memberships/m-2/status')
            .set('Authorization', 'Bearer tok-manager')
            .send({ status: 'active' })
        ).status
      ).toBe(200);

      expect(
        (
          await request(app)
            .delete('/api/memberships/m-2')
            .set('Authorization', 'Bearer tok-athlete-2')
        ).status
      ).toBe(403);
      expect(deleteSpy).not.toHaveBeenCalled();

      expect(
        (
          await request(app)
            .delete('/api/memberships/m-2')
            .set('Authorization', 'Bearer tok-athlete')
        ).status
      ).toBe(200);
      expect(deleteSpy).toHaveBeenCalledWith('id', 'm-2');
    });
  });

  describe('/api/gym-reviews RBAC & validation', () => {
    it('ignores spoofed user_id in body and uses req.user.id', async () => {
      const insertSpy = jest.fn();
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        if (table === 'gym_reviews') {
          return {
            insert: (rows: Record<string, unknown>[]) => {
              insertSpy(rows);
              return {
                select: () => ({
                  single: async () => ({ data: { id: 'rev-1', ...rows[0] }, error: null }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const res = await request(app)
        .post('/api/gym-reviews')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ gym_id: 'gym-1', user_id: 'athlete-2', score: 5 });

      expect(res.status).toBe(201);
      expect(insertSpy).toHaveBeenCalledWith([{ gym_id: 'gym-1', user_id: 'athlete-1', score: 5 }]);
      expect(mockRpc).toHaveBeenCalledWith('recalculate_gym_totals', { p_gym_id: 'gym-1' });
    });

    it.each([4.5, '5', null, 0, 6])('rejects invalid review score %p with 400', async (badScore) => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const res = await request(app)
        .post('/api/gym-reviews')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ gym_id: 'gym-1', score: badScore });

      expect(res.status).toBe(400);
    });

    it('forbids checking another user review status with 403', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const res = await request(app)
        .get('/api/gym-reviews/check/gym-1/athlete-2')
        .set('Authorization', 'Bearer tok-athlete');

      expect(res.status).toBe(403);
    });
  });

  describe('Mass assignment protection on PUT routes', () => {
    it('PUT /api/custom-meals/:id strips athlete_id/id/created_at and rejects empty allowed updates', async () => {
      const updateSpy = jest.fn();
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        if (table === 'custom_meals') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: { id: 'cm-1', athlete_id: 'athlete-1', name: 'Oats' },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updateSpy(payload);
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({ data: { id: 'cm-1', ...payload }, error: null }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const badRes = await request(app)
        .put('/api/custom-meals/cm-1')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ athlete_id: 'athlete-2', id: 'hacked', created_at: '2020-01-01' });
      expect(badRes.status).toBe(400);
      expect(updateSpy).not.toHaveBeenCalled();

      const okRes = await request(app)
        .put('/api/custom-meals/cm-1')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ name: 'Berry Oats', athlete_id: 'athlete-2', total_calories: 420 });
      expect(okRes.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Berry Oats', total_calories: 420 })
      );
      expect(updateSpy.mock.calls[0][0]).not.toHaveProperty('athlete_id');
    });

    it('PUT /api/exercise-logs/:id strips athlete_id/id while allowing performed_at', async () => {
      const updateSpy = jest.fn();
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        if (table === 'exercise_logs') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: { id: 'el-1', athlete_id: 'athlete-1', exercise_name: 'Bench', reps: 5 },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updateSpy(payload);
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({ data: { id: 'el-1', ...payload }, error: null }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const res = await request(app)
        .put('/api/exercise-logs/el-1')
        .set('Authorization', 'Bearer tok-athlete')
        .send({
          athlete_id: 'athlete-2',
          id: 'hacked',
          reps: 8,
          performed_at: '2026-12-01T10:00:00.000Z',
        });

      expect(res.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledWith({
        reps: 8,
        performed_at: '2026-12-01T10:00:00.000Z',
      });
    });

    it('PUT /api/metrics/:athleteId strips forbidden fields and activity, normalizes goal', async () => {
      const updateSpy = jest.fn();
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        if (table === 'athlete_metrics') {
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({ data: { id: 'am-1', athlete_id: 'athlete-1' }, error: null }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              updateSpy(payload);
              return {
                eq: () => ({
                  select: () => ({
                    single: async () => ({ data: { id: 'am-1', ...payload }, error: null }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });

      const badRes = await request(app)
        .put('/api/metrics/athlete-1')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ athlete_id: 'athlete-2', id: 'fake', updated_at: '2020-01-01' });
      expect(badRes.status).toBe(400);
      expect(updateSpy).not.toHaveBeenCalled();

      const okRes = await request(app)
        .put('/api/metrics/athlete-1')
        .set('Authorization', 'Bearer tok-athlete')
        .send({
          athlete_id: 'athlete-2',
          activity: 1.55,
          goal: 'lose',
          gender: 'male',
          date_of_birth: '1999-05-14',
          weight_kg: 80,
          height_cm: 180,
        });
      expect(okRes.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledTimes(1);
      const sentPayload = updateSpy.mock.calls[0][0] as Record<string, unknown>;
      expect(sentPayload.goal).toBe('weight_loss');
      expect(sentPayload).not.toHaveProperty('athlete_id');
      expect(sentPayload).not.toHaveProperty('activity');
      expect(typeof sentPayload.target_calories).toBe('number');
    });
  });

  describe('AI text length limit & malformed response handling', () => {
    beforeEach(() => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                single: async () => makeProfileQuery(val),
              }),
            }),
          };
        }
        if (table === 'custom_meals') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({ data: [], error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      });
    });

    it('rejects AI text longer than 2000 characters with 400', async () => {
      const longText = 'a'.repeat(2001);

      const nutritionRes = await request(app)
        .post('/api/nutrition/calculate')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ text: longText, athlete_id: 'athlete-1' });
      expect(nutritionRes.status).toBe(400);

      const workoutRes = await request(app)
        .post('/api/workouts/generate')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ text: longText });
      expect(workoutRes.status).toBe(400);
    });

    it('returns 502 when Gemini returns malformed JSON on nutrition or workout AI endpoints', async () => {
      mockNutritionGenerate.mockResolvedValue({
        response: { text: () => '{bad json' },
      });
      mockFitnessVoiceGenerate.mockResolvedValue({
        response: { text: () => '{"foo": "bar"}' },
      });

      const nutritionRes = await request(app)
        .post('/api/nutrition/calculate')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ text: '150g chicken', athlete_id: 'athlete-1' });
      expect(nutritionRes.status).toBe(502);

      const workoutRes = await request(app)
        .post('/api/workouts/generate')
        .set('Authorization', 'Bearer tok-athlete')
        .send({ text: '3 day gym plan, no injuries' });
      expect(workoutRes.status).toBe(502);
    });
  });
});
