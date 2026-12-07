import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { DEFAULT_DISCOVER_PREFERENCES } from '@nicotind/core';
import { DiscoverApiService } from './discover-api.service';

describe('DiscoverApiService', () => {
  let api: DiscoverApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(DiscoverApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expect1 = (url: string, method: string, body: unknown = null) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    expect(req.request.body).toEqual(body);
    req.flush({});
  };

  it('reads suggestions and asks for lookups', () => {
    api.suggestions().subscribe();
    expect1('/api/discover/suggestions', 'GET');
    api.refresh().subscribe();
    expect1('/api/discover/refresh', 'POST', {});
  });

  it('reads and saves preferences', () => {
    api.preferences().subscribe();
    expect1('/api/discover/preferences', 'GET');
    api.savePreferences(DEFAULT_DISCOVER_PREFERENCES).subscribe();
    expect1('/api/discover/preferences', 'PUT', DEFAULT_DISCOVER_PREFERENCES);
  });

  it('hides, lists and restores artists', () => {
    api.dismiss('mb-1', 'Soda Stereo').subscribe();
    expect1('/api/discover/dismissals', 'POST', { mbid: 'mb-1', name: 'Soda Stereo' });
    api.dismissals().subscribe();
    expect1('/api/discover/dismissals', 'GET');
    api.restore('mb 1').subscribe();
    expect1('/api/discover/dismissals/mb%201', 'DELETE');
  });
});
