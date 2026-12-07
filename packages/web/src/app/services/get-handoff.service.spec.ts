import { TestBed, getTestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { GetHandoffService } from './get-handoff.service';
import { SearchService } from './search.service';

function setup(current = '') {
  getTestBed().resetTestingModule();
  const navigate = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });
  const search = TestBed.inject(SearchService);
  search.setQuery(current);
  if (current) search.resultsFor.set(current);
  const resetResults = vi.spyOn(search, 'resetResults');
  return { handoff: TestBed.inject(GetHandoffService), search, navigate, resetResults };
}

describe('GetHandoffService', () => {
  it('opens Get → Add with the query in its search box, prefilled only', () => {
    const { handoff, search, navigate, resetResults } = setup('older');
    handoff.openAdd('Soda Stereo');
    expect(search.query()).toBe('Soda Stereo');
    expect(resetResults).toHaveBeenCalled();
    expect(search.autoSearch()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/get'], { queryParams: { tab: 'add' } });
  });

  it('keeps the results of the same query', () => {
    const { handoff, resetResults } = setup('Soda Stereo');
    handoff.openAdd('Soda Stereo');
    expect(resetResults).not.toHaveBeenCalled();
  });

  it('clears results when the box was edited to the handed-off query without searching it', () => {
    const { handoff, search, resetResults } = setup('Soda Stereo');
    search.setQuery('Cerati');
    handoff.openAdd('Cerati');
    expect(resetResults).toHaveBeenCalled();
  });

  it('runs the search on arrival when asked to', () => {
    const { handoff, search } = setup();
    handoff.openAdd('Soda Stereo Canción animal', { run: true });
    expect(search.autoSearch()).toBe(true);
  });
});
