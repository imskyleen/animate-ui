import { expect, test, type Page } from '../test';

test.use({ viewport: { width: 1280, height: 900 } });

const tab = (page: Page, name: 'React' | 'Vue') =>
  page.getByRole('tablist', { name: 'Framework' }).getByRole('tab', { name });

const ready = (page: Page) =>
  page.waitForFunction(() =>
    Object.keys(
      document.querySelector('[role="tablist"][aria-label="Framework"] a') ??
        {},
    ).some((k) => k.startsWith('__reactProps')),
  );

test('a component switches to the same component in the other framework', async ({
  page,
}) => {
  await page.goto('/docs/primitives/base-ui/accordion', {
    waitUntil: 'networkidle',
  });
  await expect(tab(page, 'React')).toHaveAttribute('aria-selected', 'true');
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL('**/docs/vue/primitives/reka-ui/accordion');
  await expect(tab(page, 'Vue')).toHaveAttribute('aria-selected', 'true');
  await ready(page);
  await tab(page, 'React').click();
  await page.waitForURL('**/docs/primitives/base-ui/accordion');
});

// Bug: an Animate UI page was looked for among reka-ui's, so it switched to
// the introduction; and back from Vue, a page Radix has too went to Radix's.
test('an Animate UI page switches to the same Animate UI page, both ways', async ({
  page,
}) => {
  await page.goto('/docs/primitives/animate-ui/code-block', {
    waitUntil: 'networkidle',
  });
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL('**/docs/vue/primitives/animate-ui/code-block');
  await ready(page);
  await tab(page, 'React').click();
  await page.waitForURL('**/docs/primitives/animate-ui/code-block');

  await page.goto('/docs/vue/primitives/animate-ui/tabs', {
    waitUntil: 'networkidle',
  });
  await ready(page);
  await tab(page, 'React').click();
  await page.waitForURL('**/docs/primitives/animate-ui/tabs');
});

test('switching to the same component plays no page transition', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __transitions: string[] }).__transitions = log;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((options: ViewTransitionUpdateCallback) => {
      const transition = start(options);
      transition.ready
        .then(() => new Promise(requestAnimationFrame))
        .then(() =>
          log.push(
            String(
              document
                .getAnimations()
                .filter(
                  (a) => (a.effect as KeyframeEffect | null)?.pseudoElement,
                ).length,
            ),
          ),
        )
        .catch(() => log.push('skipped'));
      return transition;
    }) as typeof document.startViewTransition;
  });
  await page.goto('/docs/primitives/radix-ui/switch', {
    waitUntil: 'networkidle',
  });
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL('**/docs/vue/primitives/reka-ui/switch');
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __transitions: string[] }).__transitions,
      ),
    )
    .toEqual(['0']);
});

test('a page without a counterpart goes to the introduction', async ({
  page,
}) => {
  await page.goto('/docs/changelog', { waitUntil: 'networkidle' });
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL(/\/docs\/vue$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Introduction',
  );
});

test('a guide page switches to its Vue counterpart, the package page to the other package page', async ({
  page,
}) => {
  await page.goto('/docs/cli', { waitUntil: 'networkidle' });
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL('**/docs/vue/cli');
  await page.goto('/docs/react', { waitUntil: 'networkidle' });
  await ready(page);
  await tab(page, 'Vue').click();
  await page.waitForURL('**/docs/vue/vue');
  await expect(tab(page, 'Vue')).toHaveAttribute('aria-selected', 'true');
  await ready(page);
  await tab(page, 'React').click();
  await page.waitForURL('**/docs/react');
});

test('in light mode, the docs tabs with a background sit on the code block gray', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/docs/vue/primitives/reka-ui/switch', {
    waitUntil: 'networkidle',
  });
  const gray = await page
    .locator('figure.shiki')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const list of [
    page.getByRole('tablist', { name: 'Framework' }),
    page.locator('[data-slot="install-tabs"] [role="tablist"]').first(),
  ])
    expect(
      await list.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(gray);
});

test('each framework has its own sidebar', async ({ page }) => {
  const sidebar = page.locator('#nd-sidebar');
  await page.goto('/docs/vue/primitives/reka-ui/switch', {
    waitUntil: 'networkidle',
  });
  await expect(sidebar.getByRole('link', { name: 'Checkbox' })).toHaveAttribute(
    'href',
    '/docs/vue/primitives/reka-ui/checkbox',
  );
  await expect(
    sidebar.getByRole('link', { name: 'Backgrounds' }),
  ).toHaveAttribute('href', /^\/docs\/vue\/backgrounds/);
  await page.goto('/docs/cli', { waitUntil: 'networkidle' });
  await expect(sidebar.getByRole('link', { name: 'Backgrounds' })).toHaveCount(
    1,
  );
  await expect(
    sidebar.locator('a[href^="/docs/vue"]:not([role="tab"])'),
  ).toHaveCount(0);
});

const samplePanel = (page: Page) =>
  page.evaluate(async () => {
    const out: { x: number; opacity: number; vue: boolean }[] = [];
    const start = performance.now();
    while (performance.now() - start < 2500) {
      await new Promise((r) => requestAnimationFrame(r));
      const panel = document.querySelector(
        '#nd-sidebar [data-slot="sidebar-scroll"] > div:first-child',
      );
      if (!panel) continue;
      const style = getComputedStyle(panel);
      out.push({
        x: new DOMMatrix(style.transform).m41,
        opacity: Number(style.opacity),
        vue: !!panel.querySelector('a[href^="/docs/vue/"]'),
      });
      if (out.length > 5 && out.at(-1)!.vue && out.at(-1)!.opacity === 1) break;
    }
    return out;
  });

for (const reduced of [false, true])
  test(`the sidebar's links slide toward the framework picked${reduced ? ', or only fade under reduced motion' : ''}`, async ({
    page,
  }) => {
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/docs/vue/primitives/reka-ui/switch', {
      waitUntil: 'networkidle',
    });
    await page.goto('/docs/primitives/radix-ui/switch', {
      waitUntil: 'networkidle',
    });
    await ready(page);
    const frames = samplePanel(page);
    await tab(page, 'Vue').click();
    const samples = await frames;
    const leaving = samples.filter((s) => !s.vue && s.opacity < 1);
    const coming = samples.filter((s) => s.vue && s.opacity < 1);
    expect(leaving.length).toBeGreaterThan(1);
    expect(coming.length).toBeGreaterThan(2);
    if (reduced) {
      for (const s of samples) expect(s.x).toBe(0);
    } else {
      expect(Math.min(...leaving.map((s) => s.x))).toBeLessThan(-4);
      expect(Math.max(...coming.map((s) => s.x))).toBeGreaterThan(4);
    }
    const last = samples.at(-1)!;
    expect(Math.abs(last.x)).toBeLessThan(0.5);
    expect(last).toMatchObject({ opacity: 1, vue: true });
  });

// Bug: the switch sat at the top of the sidebar's scroll and scrolled away with the list.
test('the switch stays in view while the sidebar list scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Hydrated first: the sidebar then scrolls its active link into view.
  await page.goto('/docs/vue/primitives/reka-ui/accordion', {
    waitUntil: 'networkidle',
  });
  const list = page.getByRole('tablist', { name: 'Framework' });
  const before = (await list.boundingBox())!;
  await page
    .locator('#nd-sidebar [data-slot="sidebar-scroll"]')
    .evaluate((el) => (el.scrollTop = 700));
  await expect
    .poll(() =>
      page
        .locator('#nd-sidebar [data-slot="sidebar-scroll"]')
        .evaluate((el) => el.scrollTop),
    )
    .toBeGreaterThan(300);
  const after = (await list.boundingBox())!;
  expect(after.y).toBeCloseTo(before.y, 0);
  await expect(list).toBeInViewport({ ratio: 1 });
});
