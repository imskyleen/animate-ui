import { expect, test } from '@playwright/test';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';

import { config } from '../../proxy';

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, url });

test('the proxy only runs on docs pages', () => {
  for (const url of ['/docs', '/docs/components/button', '/docs/skills.md'])
    expect(runs(url), url).toBe(true);
  for (const url of [
    '/',
    '/_next/static/chunks/main.js',
    '/og/docs/skills/image.png',
    '/r/button.json',
    '/llms.txt',
    '/favicon.ico',
  ])
    expect(runs(url), url).toBe(false);
});

test('client navigations to docs pages skip the proxy', () => {
  expect(
    unstable_doesMiddlewareMatch({
      config,
      url: '/docs/installation',
      headers: { rsc: '1' },
    }),
  ).toBe(false);
});

test('docs pages still answer in markdown when asked', async ({ request }) => {
  const suffix = await request.get('/docs/skills.md');
  expect(await suffix.text()).toMatch(/^# /m);

  const negotiated = await request.get('/docs/skills', {
    headers: { Accept: 'text/markdown' },
  });
  expect(negotiated.headers()['vary']).toContain('Accept');
  expect(await negotiated.text()).toMatch(/^# /m);
});
