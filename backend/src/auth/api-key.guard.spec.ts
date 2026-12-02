import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { EnvironmentVariables } from '../config/env.validation';
import { ApiKeyGuard } from './api-key.guard';
import { Public } from './public.decorator';

@Controller('test-auth')
class TestAuthController {
  @Get('protected')
  getProtected(): { ok: boolean } {
    return { ok: true };
  }

  @Public()
  @Get('public')
  getPublic(): { public: boolean } {
    return { public: true };
  }
}

describe('ApiKeyGuard (HTTP & Unit)', () => {
  let app: INestApplication;
  const validApiKey = 'super-secret-test-key-12345';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestAuthController],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: keyof EnvironmentVariables) => {
              if (key === 'API_KEY') {
                return validApiKey;
              }
              return undefined;
            }),
          },
        },
        ApiKeyGuard,
        {
          provide: APP_GUARD,
          useExisting: ApiKeyGuard,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows requests with a valid X-API-Key header', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('X-API-Key', validApiKey)
      .expect(200)
      .expect({ ok: true });
  });

  it('allows requests with a valid Authorization Bearer token', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('Authorization', `Bearer ${validApiKey}`)
      .expect(200)
      .expect({ ok: true });
  });

  it('accepts case-insensitive Bearer prefix', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('Authorization', `bearer ${validApiKey}`)
      .expect(200);
  });

  it('rejects requests missing an API key with 401', async () => {
    const res = await request(app.getHttpServer()).get('/test-auth/protected').expect(401);
    expect(res.body.message).toBe('Unauthorized');
  });

  it('rejects requests with an invalid API key (same length) with 401', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('X-API-Key', 'super-secret-test-key-99999')
      .expect(401);
  });

  it('rejects requests with an invalid API key (different length) with 401', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('Authorization', 'Bearer short')
      .expect(401);
  });

  it('rejects malformed Authorization headers with 401', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/protected')
      .set('Authorization', `Basic ${validApiKey}`)
      .expect(401);
  });

  it('allows unauthenticated access to @Public() routes', async () => {
    await request(app.getHttpServer())
      .get('/test-auth/public')
      .expect(200)
      .expect({ public: true });
  });
});
