/**
 * Chromium fails a request with `net::ERR_NETWORK_CHANGED` when ANY host network
 * interface changes — loopback requests included. On a machine running Docker, a
 * container or network starting or stopping is enough, and a story whose dynamic
 * `import()` of its own chunk dies that way never renders (#2084, #2094).
 *
 * Measured: churning one Docker bridge every 2 s during a run failed 11 of 286
 * stories in the smoke gate and 12 in the visual gate.
 *
 * Both Storybook gates use this to visit such a story again. Only a failure
 * seen together with this specific error, and with no other error, is retried, and every retry is reported,
 * so a story that is genuinely broken still fails.
 */
export const NETWORK_CHANGED = 'net::ERR_NETWORK_CHANGED';

/**
 * Re-visits allowed per story. One was not enough under the measured churn: a
 * second load can itself be hit, and was once in 286 (#2094).
 */
export const NETWORK_CHANGED_RETRIES = 2;

/** What a chunk import killed by a network change looks like from the page. */
const NETWORK_SHAPED = /ERR_NETWORK_CHANGED|Failed to fetch dynamically imported module/;

/**
 * True when every recorded error is the network change or the import it killed.
 * Anything else, such as a play-function assertion, is a real failure and must not
 * be retried away, even if a network change happened during the same visit.
 *
 * @param {readonly (string | null | undefined)[]} errors
 */
export function onlyNetworkErrors(errors) {
  return errors.every((e) => !e || NETWORK_SHAPED.test(e));
}

/**
 * Count `ERR_NETWORK_CHANGED` request failures on `page` from now on.
 *
 * @param {{ on(event: 'requestfailed', fn: (req: any) => void): unknown, off(event: 'requestfailed', fn: (req: any) => void): unknown }} page
 */
export function watchNetworkChanged(page) {
  let count = 0;
  const onFailed = (req) => {
    if (req.failure()?.errorText === NETWORK_CHANGED) count++;
  };
  page.on('requestfailed', onFailed);
  return {
    /** True when a request failed with ERR_NETWORK_CHANGED since the last reset. */
    seen: () => count > 0,
    reset: () => {
      count = 0;
    },
    stop: () => page.off('requestfailed', onFailed),
  };
}
