import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { createApp } from '../../src/app.js';
import { openApiRegistry } from '../../src/common/openapi/registry.js';

interface Media {
  schema?: z.ZodType;
  example?: unknown;
}
interface RouteConfig {
  path: string;
  method: string;
  summary?: string;
  tags?: string[];
  responses: Record<string, { content?: Record<string, Media> }>;
}

function routes(): RouteConfig[] {
  createApp();
  return (openApiRegistry.definitions as { type: string; route?: RouteConfig }[])
    .filter((definition) => definition.type === 'route')
    .map((definition) => definition.route!);
}

describe('route docs (INV-11)', () => {
  it('documents GET /health under the System tag', () => {
    const health = routes().find((route) => route.path === '/health' && route.method === 'get');
    expect(health).toBeDefined();
    expect(health?.tags).toEqual(['System']);
    expect(health?.responses['200']?.content?.['application/json']?.example).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it('gives every response with a body an example that satisfies its schema', () => {
    for (const route of routes()) {
      for (const [status, response] of Object.entries(route.responses)) {
        const media = response.content?.['application/json'];
        if (!media) continue;
        const where = `${route.method.toUpperCase()} ${route.path} ${status}`;
        expect(media.example, where).toBeDefined();
        expect(() => media.schema!.parse(media.example), where).not.toThrow();
      }
    }
  });

  it('starts every summary with a capital letter and names the System, Auth or other tag', () => {
    for (const route of routes()) {
      expect(route.summary, route.path).toMatch(/^[A-Z]/);
      expect(route.tags?.length, route.path).toBeGreaterThan(0);
    }
  });
});
