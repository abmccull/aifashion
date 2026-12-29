const request = require('supertest');
const express = require('express');
const healthRoutes = require('../../../routes/health');

describe('health routes', () => {
  const app = express();
  app.use('/health', healthRoutes);

  it('returns a liveness payload on GET /health', async () => {
    const response = await request(app).get('/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.service).toBe('nano-banana-api');
  });

  it('returns a liveness payload on GET /health/live', async () => {
    const response = await request(app).get('/health/live').expect(200);
    expect(response.body.status).toBe('ok');
  });
});
