export declare const NETWORK_CHANGED: 'net::ERR_NETWORK_CHANGED';
export declare const NETWORK_CHANGED_RETRIES: number;
export declare function onlyNetworkErrors(errors: readonly (string | null | undefined)[]): boolean;

interface RequestFailedSource {
  on(event: 'requestfailed', fn: (req: { failure(): { errorText: string } | null }) => void): unknown;
  off(event: 'requestfailed', fn: (req: { failure(): { errorText: string } | null }) => void): unknown;
}

export declare function watchNetworkChanged(page: RequestFailedSource): {
  seen(): boolean;
  reset(): void;
  stop(): void;
};
