import { expect, test, type Page } from '../test';

const snapshot = (page: Page) =>
  page.evaluate(() => {
    const round = (value: string) =>
      value.replace(/-?\d+\.?\d*(e-?\d+)?/g, (n) => {
        const x = Math.round(Number(n) * 10) / 10;
        return String(Object.is(x, -0) ? 0 : x);
      });
    const ATTRIBUTES = [
      'd',
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'x',
      'y',
      'x1',
      'x2',
      'y1',
      'y2',
      'width',
      'height',
      'points',
      'stroke-dasharray',
      'stroke-dashoffset',
      'opacity',
      'transform',
    ];
    const result: Record<string, string> = {};
    for (const host of document.querySelectorAll<HTMLElement>('[data-icon]')) {
      const svg = host.querySelector('svg')!;
      result[host.dataset.icon!] = [svg, ...svg.querySelectorAll('*')]
        .map((el) => {
          const cs = getComputedStyle(el);
          // Motion 15 gaps a path by 1 - pathLength (14 by 1) and leaves
          // a zero offset unwritten: from offset 0, any gap reaching the
          // path's end draws the same.
          const [dash, gap] = cs.strokeDasharray.split(',').map(parseFloat);
          const fromStart =
            gap !== undefined &&
            dash! + gap >= 0.999 &&
            parseFloat(cs.strokeDashoffset) === 0;
          const drawn = fromStart && dash === 1;
          const filled = cs.fill !== 'none' && cs.fill !== 'rgba(0, 0, 0, 0)';
          return round(
            [
              el.tagName,
              cs.transform,
              cs.opacity,
              drawn
                ? 'none'
                : fromStart
                  ? `${dash}px, 1px`
                  : cs.strokeDasharray,
              fromStart ? '0px' : cs.strokeDashoffset,
              filled ? cs.fillOpacity : '',
              ...ATTRIBUTES.map((name) =>
                fromStart && name.startsWith('stroke-dash')
                  ? null
                  : el.getAttribute(name),
              ),
            ].join('|'),
          );
        })
        .join('\n');
    }
    return result;
  });

const SWEEPS = [
  { name: 'react', path: '/tests/fixtures/icons-sweep' },
  {
    name: 'react hugeicons',
    path: '/tests/fixtures/icons-sweep?lib=hugeicons',
  },
  { name: 'vue', path: '/tests/vue-demos/fixtures/icons-sweep' },
  {
    name: 'vue hugeicons',
    path: '/tests/vue-demos/fixtures/icons-sweep?lib=hugeicons',
  },
];

const open = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 1600, height: 4000 });
  await page.goto(path, { waitUntil: 'networkidle' });
  await page.getByTestId('ready').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(500);
};

for (const sweep of SWEEPS)
  test(`${sweep.name}: every icon animation moves, and returns to rest when stopped midway`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await open(page, sweep.path);
    const play = page.getByRole('button', { name: 'Play' });

    const rest = await snapshot(page);
    const names = Object.keys(rest);
    expect(names.length).toBeGreaterThan(400);

    await play.click();
    const moved = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(100);
      const frame = await snapshot(page);
      for (const name of names) if (frame[name] !== rest[name]) moved.add(name);
    }
    expect(names.filter((name) => !moved.has(name))).toEqual([]);

    for (const playFor of [0, 250]) {
      if (playFor) {
        await play.click();
        await page.waitForTimeout(playFor);
      }
      await play.click();
      await page.waitForTimeout(3500);
      const back = await snapshot(page);
      expect(names.filter((name) => back[name] !== rest[name])).toEqual([]);
    }
  });

test('the Vue icons rest exactly like the React ones', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, '/tests/fixtures/icons-sweep');
  const react = await snapshot(page);
  await open(page, '/tests/vue-demos/fixtures/icons-sweep');
  const vue = await snapshot(page);
  expect(Object.keys(vue).sort()).toEqual(Object.keys(react).sort());
  expect(
    Object.keys(react).filter((name) => vue[name] !== react[name]),
  ).toEqual([]);
});

for (const sweep of SWEEPS.filter((s) => s.name.startsWith('react')))
  test(`${sweep.name}: no moving part of an icon turns or scales about the corner of the SVG`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await open(page, sweep.path);
    await page.getByRole('button', { name: 'Play' }).click();
    const cornered = new Set<string>();
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(100);
      // Motion 15 leaves a raw `transform` string about the SVG's corner.
      for (const name of await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-icon]')]
          .filter((host) =>
            [...host.querySelectorAll<SVGElement>('svg *')].some(
              (el) =>
                !['', 'none'].includes(el.style.transform) &&
                getComputedStyle(el).transformBox === 'view-box' &&
                getComputedStyle(el).transformOrigin === '0px 0px',
            ),
          )
          .map((host) => host.dataset.icon!),
      ))
        cornered.add(name);
    }
    expect([...cornered]).toEqual([]);
  });

for (const sweep of SWEEPS.filter((s) => s.name.startsWith('react')))
  test(`${sweep.name}: a path drawn along its length never wraps around to its start`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await open(page, sweep.path);
    await page.getByRole('button', { name: 'Play' }).click();
    const wrapped = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(60);
      // Motion 15 gaps an offset path by 1 - pathLength, so its dash repeats.
      for (const name of await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-icon]')]
          .filter((host) =>
            [...host.querySelectorAll('svg *')].some((el) => {
              const cs = getComputedStyle(el);
              const gap = parseFloat(cs.strokeDasharray.split(',')[1] ?? '');
              return parseFloat(cs.strokeDashoffset) !== 0 && gap < 0.999;
            }),
          )
          .map((host) => host.dataset.icon!),
      ))
        wrapped.add(name);
    }
    expect([...wrapped]).toEqual([]);
  });
