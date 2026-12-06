import { expect, test, type Page, type Request } from '@playwright/test';

// Each of these requests is billed on Vercel: a docs page view must not fire dozens.
const isPrefetch = (request: Request) =>
  request.headers()['next-router-prefetch'] === '1';

function prefetches(page: Page) {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (isPrefetch(request)) urls.push(new URL(request.url()).pathname);
  });
  return urls;
}

test('sidebar links prefetch on hover, not when they come on screen', async ({
  page,
}) => {
  const urls = prefetches(page);
  await page.goto('/docs/installation', { waitUntil: 'networkidle' });
  const sidebar = page.locator('#nd-sidebar');
  // Scrolled without the pointer on it: every link comes on screen, none is hovered.
  await sidebar
    .locator('[data-slot="sidebar-scroll"]')
    .evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(500);
  expect(urls).toEqual([]);

  const link = sidebar.locator('a[href^="/docs/"]').nth(3);
  const href = await link.getAttribute('href');
  await link.hover();
  await expect.poll(() => urls).toContain(href);
});

test('preview cards prefetch on hover only', async ({ page }) => {
  const urls = prefetches(page);
  await page.goto('/docs/primitives', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  expect(urls).toEqual([]);

  const card = page.locator('[data-slot="preview-card"]').first();
  const href = await card.getAttribute('href');
  await card.hover();
  await expect.poll(() => urls).toContain(href);
});

test('search downloads one static index, not a request per keystroke', async ({
  page,
}) => {
  const searches: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/search')
      searches.push(request.url());
  });
  await page.goto('/docs', { waitUntil: 'networkidle' });
  const input = page.getByPlaceholder('Search');
  // A click before hydration is lost: click until the dialog is there.
  await expect(async () => {
    await page.getByRole('button', { name: /^Search/ }).click();
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass();
  await input.pressSequentially('accordion');
  await expect(
    page
      .getByRole('dialog')
      .getByText(/accordion/i)
      .first(),
  ).toBeVisible();
  expect(searches).toHaveLength(1);
  expect(new URL(searches[0]).search).toBe('');
});

test('the search index stays light but still finds headings and descriptions', async ({
  request,
}) => {
  const response = await request.get('/api/search');
  // Page bodies made it 7 MB, read by every visitor opening search.
  expect((await response.body()).byteLength).toBeLessThan(2_000_000);
  const { docs } = (await response.json()).docs as {
    docs: Record<string, { type: string; content: string; url: string }>;
  };
  const entries = Object.values(docs);
  expect(entries).toContainEqual(
    expect.objectContaining({
      type: 'heading',
      url: '/docs/accessibility#reduced-motion',
    }),
  );
  expect(entries).toContainEqual(
    expect.objectContaining({
      type: 'text',
      url: '/docs/accessibility',
      content: expect.stringMatching(/never gets in the way/),
    }),
  );
});

test('example pages are cached after their first render', async ({
  request,
}) => {
  const url = '/examples/radix-ui/accordion';
  expect((await request.get(url)).status()).toBe(200);
  await expect
    .poll(async () => (await request.get(url)).headers()['x-nextjs-cache'])
    .toBe('HIT');
});

test('test pages are not served in production', async ({ request }) => {
  const response = await request.get('/tests/motion', { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers()['location']).toBe('/');
});
