import { TestBed, getTestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { DiscoverSuggestions } from '@nicotind/core';
import { DiscoverApiService } from './api/discover-api.service';
import { DISCOVER_POLL_MS, DiscoverService } from './discover.service';

const tile = (mbid: string) => ({
  mbid,
  name: mbid.toUpperCase(),
  because: [],
  genres: [],
  albums: [],
});
const payload = (over: Partial<DiscoverSuggestions> = {}): DiscoverSuggestions => ({
  state: 'ready',
  seedSource: 'library',
  pending: 0,
  capabilities: { catalog: true, source: true },
  rows: [
    {
      kind: 'seed',
      seed: { id: 'a', name: 'A' },
      pending: 0,
      suggestions: [tile('x'), tile('y'), tile('z')],
    },
  ],
  ...over,
});

function setup(answers: DiscoverSuggestions[], api: Record<string, unknown> = {}) {
  const queue = [...answers];
  const mock = {
    suggestions: vi.fn(() => of(queue.length > 1 ? queue.shift()! : queue[0]!)),
    refresh: vi.fn(() => of({ outcome: 'started' })),
    dismiss: vi.fn(() => of({ ok: true })),
    ...api,
  };
  getTestBed().resetTestingModule();
  TestBed.configureTestingModule({ providers: [{ provide: DiscoverApiService, useValue: mock }] });
  return { svc: TestBed.inject(DiscoverService), mock };
}

describe('DiscoverService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('loads, and asks for nothing when every lookup is done', async () => {
    const { svc, mock } = setup([payload()]);
    await svc.start();
    expect(svc.suggestions()?.rows[0]!.suggestions).toHaveLength(3);
    expect(mock.refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS * 3);
    expect(mock.suggestions).toHaveBeenCalledTimes(1);
  });

  it('asks for lookups once when some are missing, then polls while they fill', async () => {
    const { svc, mock } = setup([
      payload({ pending: 5 }),
      payload({ pending: 3, state: 'filling' }),
      payload({ pending: 0, state: 'ready' }),
    ]);
    await svc.start();
    expect(mock.refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    expect(svc.suggestions()?.state).toBe('filling');
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    expect(svc.suggestions()?.state).toBe('ready');
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS * 3);
    expect(mock.suggestions).toHaveBeenCalledTimes(3);
    expect(mock.refresh).toHaveBeenCalledTimes(1);
  });

  it('does not ask for lookups a run is already making', async () => {
    const { svc, mock } = setup([payload({ pending: 5, state: 'filling' }), payload()]);
    await svc.start();
    expect(mock.refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    expect(mock.suggestions).toHaveBeenCalledTimes(2);
  });

  it('does not poll when lookups are held back', async () => {
    const { svc, mock } = setup([payload({ pending: 5 })], {
      refresh: vi.fn(() => of({ outcome: 'paused' })),
    });
    await svc.start();
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS * 3);
    expect(mock.suggestions).toHaveBeenCalledTimes(1);
  });

  it('stops polling on stop()', async () => {
    const { svc, mock } = setup([payload({ state: 'filling', pending: 2 })]);
    await svc.start();
    svc.stop();
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS * 3);
    expect(mock.suggestions).toHaveBeenCalledTimes(1);
  });

  it('says when the suggestions could not be read', async () => {
    const { svc } = setup([], { suggestions: vi.fn(() => throwError(() => new Error('down'))) });
    await svc.start();
    expect(svc.failed()).toBe(true);
  });

  it('hides an artist at once, and puts it back when the server refuses', async () => {
    const answer = new Subject<{ ok: boolean }>();
    const { svc, mock } = setup([payload()], { dismiss: vi.fn(() => answer) });
    await svc.start();
    const done = svc.dismiss(tile('y'));
    expect(svc.suggestions()?.rows[0]!.suggestions.map((s) => s.mbid)).toEqual(['x', 'z']);
    expect(mock.dismiss).toHaveBeenCalledWith('y', 'Y');
    answer.error(new Error('nope'));
    expect(await done).toBe(false);
    expect(svc.suggestions()?.rows[0]!.suggestions.map((s) => s.mbid)).toEqual(['x', 'y', 'z']);
  });

  it('shows an artist again once it is restored in Settings', async () => {
    const { svc } = setup([payload()]);
    await svc.start();
    await svc.dismiss(tile('y'));
    svc.unhide('y');
    expect(svc.suggestions()?.rows[0]!.suggestions.map((s) => s.mbid)).toEqual(['x', 'y', 'z']);
  });

  it('puts back only the artist whose dismissal failed', async () => {
    const failX = new Subject<unknown>();
    const { svc } = setup([payload()], {
      dismiss: vi.fn((mbid: string) => (mbid === 'x' ? failX : of({ ok: true }))),
    });
    await svc.start();
    const x = svc.dismiss({ mbid: 'x', name: 'X' });
    await svc.dismiss({ mbid: 'y', name: 'Y' });
    failX.error(new Error('down'));
    await x;
    expect(svc.suggestions()!.rows[0]!.suggestions.map((t) => t.mbid)).toEqual(['x', 'z']);
  });

  it('keeps a dismissed artist hidden when an older read comes back with it', async () => {
    const late = new Subject<DiscoverSuggestions>();
    const { svc, mock } = setup([payload({ state: 'filling' })]);
    await svc.start();
    mock.suggestions.mockReturnValueOnce(late);
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    await svc.dismiss({ mbid: 'x', name: 'X' });
    late.next(payload());
    late.complete();
    await vi.advanceTimersByTimeAsync(0);
    expect(svc.suggestions()!.rows[0]!.suggestions.map((t) => t.mbid)).toEqual(['y', 'z']);
  });

  it('keeps following a run through a failed read, and says so when reads keep failing', async () => {
    const { svc, mock } = setup([payload({ state: 'filling', pending: 3 })]);
    await svc.start();
    mock.suggestions.mockReturnValueOnce(throwError(() => new Error('blip')));
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    expect(svc.suggestions()!.state).toBe('filling');
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS);
    expect(mock.suggestions).toHaveBeenCalledTimes(3);
    mock.suggestions.mockReturnValue(throwError(() => new Error('down')));
    await vi.advanceTimersByTimeAsync(DISCOVER_POLL_MS * 10);
    expect(svc.suggestions()!.state).toBe('unavailable');
  });

  it('never shows a read that started before a sign-out', async () => {
    const late = new Subject<DiscoverSuggestions>();
    const { svc } = setup([payload()], { suggestions: vi.fn(() => late) });
    const started = svc.start();
    svc.reset();
    late.next(payload());
    late.complete();
    await started;
    expect(svc.suggestions()).toBeNull();
  });

  it('drops a read that a closed-and-reopened tab overtook', async () => {
    const older = new Subject<DiscoverSuggestions>();
    const reads = [older, of(payload({ rows: [] }))];
    const { svc } = setup([payload()], { suggestions: vi.fn(() => reads.shift()!) });
    void svc.start();
    svc.stop();
    await svc.start();
    older.next(payload());
    older.complete();
    await Promise.resolve();
    expect(svc.suggestions()?.rows).toEqual([]);
  });

  it('forgets everything on reset', async () => {
    const { svc } = setup([payload({ state: 'filling', pending: 2 })]);
    await svc.start();
    svc.reset();
    expect(svc.suggestions()).toBeNull();
    expect(svc.failed()).toBe(false);
  });
});
