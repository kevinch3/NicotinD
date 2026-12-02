import { describe, expect, it } from 'bun:test';
import { EventEmitter } from 'node:events';
import { NETWORK_CHANGED, onlyNetworkErrors, watchNetworkChanged } from './network-changed.mjs';

const failed = (errorText: string | null) => ({
  failure: () => (errorText === null ? null : { errorText }),
});

describe('watchNetworkChanged', () => {
  it('sees only ERR_NETWORK_CHANGED, not other request failures', () => {
    const page = new EventEmitter();
    const net = watchNetworkChanged(page);
    page.emit('requestfailed', failed('net::ERR_ABORTED'));
    page.emit('requestfailed', failed(null));
    expect(net.seen()).toBe(false);
    page.emit('requestfailed', failed(NETWORK_CHANGED));
    expect(net.seen()).toBe(true);
  });

  // Each visit resets, so a retry is decided by what happened during THAT visit.
  it('forgets earlier failures on reset', () => {
    const page = new EventEmitter();
    const net = watchNetworkChanged(page);
    page.emit('requestfailed', failed(NETWORK_CHANGED));
    net.reset();
    expect(net.seen()).toBe(false);
  });

  it('stops listening on stop', () => {
    const page = new EventEmitter();
    const net = watchNetworkChanged(page);
    net.stop();
    expect(page.listenerCount('requestfailed')).toBe(0);
    page.emit('requestfailed', failed(NETWORK_CHANGED));
    expect(net.seen()).toBe(false);
  });
});

describe('onlyNetworkErrors', () => {
  it('accepts the network change and the import it killed', () => {
    expect(
      onlyNetworkErrors([
        'Failed to load resource: net::ERR_NETWORK_CHANGED',
        'TypeError: Failed to fetch dynamically imported module: http://127.0.0.1:1/a.js',
        null,
      ]),
    ).toBe(true);
  });

  // A play assertion during the same visit is a real failure; a retry must not erase it.
  it('rejects any other error alongside it', () => {
    expect(
      onlyNetworkErrors([
        'Failed to load resource: net::ERR_NETWORK_CHANGED',
        'Error: expected menu to open',
      ]),
    ).toBe(false);
  });

  it('accepts a visit that recorded no errors at all (rendered nothing)', () => {
    expect(onlyNetworkErrors([])).toBe(true);
  });
});
