/**
 * The Storybook catalog gates: render every story and fail on any that throws
 * (`--smoke`), and run axe over every story (`--a11y`, gating only under `--strict`).
 *
 *   bun run smoke:storybook            render check only
 *   bun run a11y:storybook             axe, report only, always exits 0
 *   bun run a11y:storybook:strict      axe, exit 1 on any violation
 *   bun run gates:storybook            both, both gating — what CI and `verify` run
 *
 * WHY both live in one script: they are the same traversal. Two scripts meant two
 * browsers and two full passes over 138 stories — 114s + 159s of the `ci` job to answer
 * two questions about the same page. One visit answers both, and `visitStories` spreads
 * the catalog across a pool of contexts.
 *
 * WHY smoke exists at all: `build:storybook` compiles stories, it does not run them. The
 * first green build of this catalog shipped 67 of 139 stories that threw on mount — an
 * empty router route table made every RouterLink-bearing component throw NG04002, and
 * UpdateService could not resolve SwUpdate. Both are invisible to a type check and to
 * webpack.
 *
 * WHY a11y does NOT gate by default: a new gate that starts red gets disabled rather
 * than fixed — see docs/storybook.md. It was promoted to `--strict` in CI only once it
 * was already at zero.
 *
 * The two checks keep **independent** exit contributions: smoke always gates when it
 * runs; axe gates only under `--strict`. Running them together no longer lets a smoke
 * failure short-circuit the axe report (the old `&&` between two scripts did), so one
 * run tells you about both.
 */
import AxeBuilder from '@axe-core/playwright';
import {
  NETWORK_CHANGED_RETRIES,
  onlyNetworkErrors,
  watchNetworkChanged,
} from './lib/network-changed.mjs';
import { readStories, storyUrl, visitStories } from './lib/storybook-runner.mjs';

const SMOKE = process.argv.includes('--smoke');
const A11Y = process.argv.includes('--a11y');
const STRICT = process.argv.includes('--strict');
/** Print every failing element with its story, for fixing them one by one. */
const VERBOSE = process.argv.includes('--verbose');

if (!SMOKE && !A11Y) {
  console.error('Nothing to do: pass --smoke, --a11y, or both.');
  process.exit(2);
}

/**
 * A story is ready when its root has content — the exact condition the smoke check
 * asserts on — or when Storybook's error display becomes visible, which is a story that
 * failed and should be reported now rather than after a timeout.
 *
 * This replaced `waitUntil: 'networkidle'`, which imposed a hard ~500ms quiet-window
 * floor on every story on top of load. `load` still waits for stylesheets, which axe's
 * contrast rules need; only the idle window is gone.
 */
const RENDER_TIMEOUT_MS = 15_000;

function ready() {
  const root = document.querySelector('#storybook-root');
  if (root && root.innerHTML.trim() !== '') return true;
  const err = document.querySelector('.sb-errordisplay, #error-message');
  if (err) {
    const s = getComputedStyle(err);
    if (s.display !== 'none' && s.visibility !== 'hidden') return true;
  }
  return false;
}

/**
 * True once no story render is still mid-`play`.
 *
 * Rendering is not the end of the story when it has a play function: `play` runs
 * after render and is async. Without waiting for it, an assertion that throws
 * lands on `page` *after* the runner has moved to the next story, and the
 * console listener attributes it to whichever story is being visited then —
 * observed for real: a menu-panel geometry failure was reported against
 * `components-metricpill--gpu-busy`. The failure was detected, but the id sent
 * you to the wrong component.
 *
 * Storybook's `StoryRender` exposes `phase`, and the settled value is
 * **`finished`** — measured against this Storybook (10.5.7) rather than assumed.
 * That matters: a wrong phase list does not fail loudly, it just never matches,
 * so every story burns the full `RENDER_TIMEOUT_MS` before the swallowed timeout
 * lets it through. The gate still behaves correctly (15s is longer than any play
 * function) while costing ~10 minutes a run — right answer, wrong reason. If a
 * Storybook upgrade renames the phase, re-measure with
 * `window.__STORYBOOK_PREVIEW__.storyRenders.map((r) => r.phase)`.
 *
 * `errored`/`aborted` are included so a genuinely failed render settles too.
 * Unknown shape (an internals change) returns true rather than hanging the gate.
 */
// The phase list is inlined rather than hoisted to a const: this predicate is
// serialized and evaluated in the browser, so it cannot close over Node-side
// bindings.
function playSettled() {
  const renders = window.__STORYBOOK_PREVIEW__?.storyRenders;
  if (!Array.isArray(renders)) return true;
  return renders.every(
    (r) => !r?.phase || ['finished', 'errored', 'aborted'].includes(r.phase),
  );
}

/**
 * Run axe over one story, retrying while `@storybook/addon-a11y`'s own scan holds the
 * page's single axe instance.
 *
 * The addon is configured in `.storybook/main.ts`, so a story iframe runs axe by itself
 * on mount; a second concurrent `axe.run()` throws "Axe is already running". The old
 * `waitUntil: 'networkidle'` hid this by accident — the 500ms quiet window was long
 * enough for the addon's scan to finish before ours started. Waiting on first render
 * instead is faster and reaches the page while the addon is still scanning, so the
 * contention has to be handled rather than waited out. Nine stories hit it on the first
 * run of the merged gate.
 *
 * Only that specific error is retried; anything else is a real failure and propagates.
 */
const AXE_BUSY = /Axe is already running/;
const AXE_RETRIES = 20;
const AXE_RETRY_MS = 100;

async function analyzeWithRetry(page, story) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await new AxeBuilder({ page })
        .include('#storybook-root')
        // WCAG 1.4.3 exempts text that is part of an inactive UI component, and axe only
        // applies that exemption to native :disabled controls. A disabled TrackRow is a
        // <div> with `opacity-40 pointer-events-none`, so its dimmed text was reported as
        // five contrast failures. Lightening it would defeat the disabled affordance; the
        // right answer is to mark it inactive (aria-disabled) and honour the exemption.
        .exclude('[aria-disabled="true"]')
        .analyze();
    } catch (e) {
      if (attempt >= AXE_RETRIES || !AXE_BUSY.test(String(e))) {
        throw new Error(`axe failed on ${story.id}: ${e}`);
      }
      await page.waitForTimeout(AXE_RETRY_MS);
    }
  }
}

/**
 * The presets axe scans each story under (#1686). A story loads in the default
 * (`midnight`); the others are switched on the loaded page, which is how the app
 * itself changes preset. `daylight` is the light preset, so between them every
 * token is exercised against both a dark and a light surface.
 */
const A11Y_THEMES = ['midnight', 'daylight'];

async function switchTheme(page, theme) {
  await page.evaluate((t) => {
    // A colour caught mid-transition is neither preset's colour: measured as
    // 1.03:1 on a button whose text and fill were both halfway across. Freeze
    // transitions for the rest of this story's scan.
    if (!document.querySelector('[data-a11y-freeze]')) {
      const style = document.createElement('style');
      style.setAttribute('data-a11y-freeze', '');
      style.textContent = '*, *::before, *::after { transition: none !important; }';
      document.head.appendChild(style);
    }
    document.documentElement.setAttribute('data-theme', t);
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, theme);
}

/**
 * Whether the app's stylesheet reached the story: a theme token is defined and
 * a Tailwind utility does what it says.
 *
 * Nothing else here would notice its absence. The first Vite build of this
 * catalog shipped with no stylesheet at all (`styles` is not read from the
 * browser target) and then with no utilities (Vite does not read
 * `postcss.config.json`). Every one of 274 stories still mounted, and axe found
 * two rules to complain about (#478). An unstyled catalog is a rendering
 * failure, so it is reported as one.
 */
function stylesheetApplied() {
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue('--theme-surface-3')
    .trim();
  const probe = document.createElement('div');
  probe.className = 'hidden';
  document.body.appendChild(probe);
  const hidden = getComputedStyle(probe).display === 'none';
  probe.remove();
  return { token: token !== '', utilities: hidden };
}

/** The fixture transport's deliberate 404 for an unmatched route is designed, not a failure. */
const isRealError = (e) => !/404|Not Found \(no Storybook fixture\)/i.test(e);

/**
 * Load one story and read back what it rendered. `broken` is the smoke verdict,
 * computed here so the caller can decide whether a retry is warranted.
 */
async function renderStory(page, story, base) {
  const errors = [];
  const onErr = (e) => errors.push(String(e));
  const onConsole = (m) => {
    if (m.type() === 'error') errors.push(m.text());
  };
  page.on('pageerror', onErr);
  page.on('console', onConsole);

  try {
    await page.goto(storyUrl(base, story), { waitUntil: 'load' });
    await page.waitForFunction(ready, undefined, { timeout: RENDER_TIMEOUT_MS });
    // Then let any play function finish, so its errors are attributed here.
    await page.waitForFunction(playSettled, undefined, { timeout: RENDER_TIMEOUT_MS });
  } catch {
    // Fall through: the root/error-box reads below turn this into a reported
    // failure ("story rendered nothing") rather than an aborted run.
  }

  const root = await page.evaluate(
    () => document.querySelector('#storybook-root')?.innerHTML.trim() ?? null,
  );
  // Storybook's error <div> is always in iframe.html; only a *visible* one is a failure.
  const errorBox = await page.evaluate(() => {
    const el = document.querySelector('.sb-errordisplay, #error-message');
    if (!el) return null;
    const s = getComputedStyle(el);
    const visible = s.display !== 'none' && s.visibility !== 'hidden';
    return visible ? (el.textContent ?? '').slice(0, 300) : null;
  });

  // Detached before axe runs, so its console output cannot reach this list.
  page.off('pageerror', onErr);
  page.off('console', onConsole);

  const real = errors.filter(isRealError);
  return { errors: real, root, errorBox, broken: !!errorBox || real.length > 0 || !root };
}

const stories = readStories();
const failures = [];
/** Stories visited a second time after ERR_NETWORK_CHANGED — reported, never silent. */
const retried = [];
/** Reported once: it is one defect of the build, not one per story. */
let stylesheetReported = false;
/** rule id -> { impact, help, helpUrl, stories:Set, nodes:number, sample:string } */
const byRule = new Map();

const { errors: visitErrors } = await visitStories({
  stories,
  visit: async (page, story, base) => {
    // A story whose only errors come from ERR_NETWORK_CHANGED is visited again
    // (#2084); any other error is reported from the first visit, never retried away.
    const net = watchNetworkChanged(page);
    let render;
    for (let attempt = 0; ; attempt++) {
      net.reset();
      render = await renderStory(page, story, base);
      const retryable =
        net.seen() && onlyNetworkErrors([...render.errors, render.errorBox]);
      if (!render.broken || attempt >= NETWORK_CHANGED_RETRIES || !retryable) break;
      retried.push(story.id);
    }
    net.stop();
    const { errors, root, errorBox } = render;

    if (SMOKE && !stylesheetReported) {
      const styled = await page.evaluate(stylesheetApplied);
      if (!styled.token || !styled.utilities) {
        stylesheetReported = true;
        failures.push({
          id: story.id,
          errorBox:
            'the app stylesheet is not applied to stories: ' +
            (styled.token ? '' : 'no theme tokens (is `styles` set on the Storybook target?) ') +
            (styled.utilities ? '' : 'no Tailwind utilities (is the PostCSS plugin wired in viteFinal?)'),
          errors: [],
        });
      }
    }

    if (SMOKE) {
      if (errorBox || errors.length) failures.push({ id: story.id, errorBox, errors: errors.slice(0, 2) });
      else if (!root) failures.push({ id: story.id, errorBox: 'story rendered nothing', errors: [] });
    }

    if (A11Y) {
      for (const theme of A11Y_THEMES) {
        if (theme !== A11Y_THEMES[0]) await switchTheme(page, theme);
        const { violations } = await analyzeWithRetry(page, story);

        for (const v of violations) {
          // One entry per rule and preset: a contrast miss on Daylight is a
          // different defect from one on Midnight.
          const key = `${v.id} (${theme})`;
          const entry = byRule.get(key) ?? {
            impact: v.impact,
            help: v.help,
            helpUrl: v.helpUrl,
            stories: new Set(),
            nodes: 0,
            sample: v.nodes[0]?.html?.slice(0, 120) ?? '',
          };
          entry.stories.add(story.title);
          entry.nodes += v.nodes.length;
          byRule.set(key, entry);
          if (VERBOSE) {
            for (const n of v.nodes) {
              const d = n.any?.[0]?.data ?? {};
              const measured = d.contrastRatio
                ? ` | ${d.fgColor} on ${d.bgColor} = ${d.contrastRatio} (needs ${d.expectedContrastRatio})`
                : '';
              console.log(
                `${key} | ${story.id} | ${n.html.slice(0, 160).replace(/\s+/g, ' ')}${measured}`,
              );
            }
          }
        }
      }
    }
  },
});

// A story the runner could not visit at all is a smoke failure — not a silent skip.
for (const { story, error } of visitErrors) {
  failures.push({ id: story.id, errorBox: `visit failed: ${error}`, errors: [] });
}

// Stories are visited concurrently, so completion order is not stable. Sort every
// collection before printing or the same catalog reports differently run to run.
failures.sort((a, b) => a.id.localeCompare(b.id));

let failed = false;

if (SMOKE) {
  retried.sort();
  const retriedNote = retried.length
    ? ` (${retried.length} re-visited after ERR_NETWORK_CHANGED: ${retried.join(', ')})`
    : '';
  console.log(
    `Storybook smoke: ${stories.length} stories, ${failures.length} failing${retriedNote}`,
  );
  for (const f of failures) console.log(JSON.stringify(f, null, 1));
  if (failures.length) failed = true;
}

if (A11Y) {
  const RANK = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  const rules = [...byRule.entries()].sort(
    (a, b) =>
      (RANK[a[1].impact] ?? 9) - (RANK[b[1].impact] ?? 9) ||
      b[1].nodes - a[1].nodes ||
      a[0].localeCompare(b[0]),
  );

  console.log(
    `\naxe over ${stories.length} stories × ${A11Y_THEMES.length} presets (${A11Y_THEMES.join(', ')}) — ${rules.length} distinct rule(s) violated\n`,
  );
  for (const [id, r] of rules) {
    console.log(`[${r.impact}] ${id} — ${r.help}`);
    console.log(
      `  ${r.nodes} node(s) across ${r.stories.size} component(s): ${[...r.stories].sort().join(', ')}`,
    );
    if (r.sample) console.log(`  e.g. ${r.sample}`);
    console.log(`  ${r.helpUrl}\n`);
  }

  if (!rules.length) console.log('No violations.\n');
  if (STRICT && rules.length) failed = true;
}

process.exit(failed ? 1 : 0);
