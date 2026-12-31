import { MOSAIC_KINDS, type MosaicKind } from '@nicotind/core';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ThemeService, THEME_PRESETS } from '../../services/theme.service';
import { RemotePlaybackService } from '../../services/remote-playback.service';
import { PlaybackWsService } from '../../services/playback-ws.service';
import {
  PreserveService,
  UNLIMITED_BUDGET,
  type AutoPreserveMode,
} from '../../services/preserve.service';
import { ChangelogModalComponent } from '../../components/changelog-modal/changelog-modal.component';
import { APP_BUILD_INFO, APP_VERSION } from '../../app.config';
import {
  MediaControlsService,
  type NowPlayingDiagnostics,
} from '../../services/media-controls.service';
import { isIosNative, isElectron, isNativePlatform, isTvUi } from '../../lib/platform';
import {
  HAPTIC_LEVELS,
  haptic,
  hapticLevel,
  hapticsAvailable,
  setHapticLevel,
  type HapticLevel,
} from '../../lib/haptics';
import {
  loadOverscanPreset,
  setOverscanPreset,
  OVERSCAN_PRESETS,
  type OverscanPreset,
} from '../../lib/tv-overscan';
import { ServerConfigService } from '../../services/server-config.service';
import { pickDirectory, setMusicDir, revealLogs } from '../../services/native/native-capabilities';
import { ConfirmService } from '../../services/confirm.service';
import { UpdateService } from '../../services/update.service';
import { InstallPromptService } from '../../services/install-prompt.service';
import { ToastService } from '../../services/toast.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { TranslateService } from '../../services/translate.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { TvNavGroupDirective } from '../../directives/tv-nav-group.directive';
import { chunk } from '../../lib/tv-nav-grid';
import { TvNavItemDirective } from '../../directives/tv-nav-item.directive';
import { IconComponent, type IconName } from '../../components/icon/icon.component';
import { SettingsGroupComponent } from '../../components/settings-group/settings-group.component';
import { BottomChromeSafeDirective } from '../../directives/bottom-chrome-safe.directive';

const GB = 1024 * 1024 * 1024;

/** Selectable offline storage budgets (bytes). */
export const BUDGET_OPTIONS: { label: string; bytes: number }[] = [
  { label: '1 GB', bytes: 1 * GB },
  { label: '2 GB', bytes: 2 * GB },
  { label: '5 GB', bytes: 5 * GB },
  { label: '10 GB', bytes: 10 * GB },
  { label: 'Unlimited', bytes: UNLIMITED_BUDGET },
];

/** Selectable auto-preserve windows. 'full' is capped server-side at 200 tracks
 * to keep a runaway radio from filling tens of GB. */
export const AUTO_PRESERVE_OPTIONS: { value: AutoPreserveMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: '1', label: 'This track' },
  { value: '5', label: 'Next 5' },
  { value: '20', label: 'Next 20' },
  { value: 'full', label: 'Whole queue' },
];

/**
 * User-scoped preferences only. Server-admin tools (streaming, library
 * processing, maintenance) live on the Admin page, and extension config (slskd
 * connection/shares/status) lives on each extension's own page under Extensions.
 * Keeping this page free of admin/extension coupling is the point of the
 * refactor — it renders identically for every user.
 */
@Component({
  selector: 'app-settings',
  imports: [
    FormsModule,
    RouterLink,
    ChangelogModalComponent,
    TranslatePipe,
    TvNavGroupDirective,
    TvNavItemDirective,
    IconComponent,
    SettingsGroupComponent,
    BottomChromeSafeDirective,
  ],
  templateUrl: './settings.component.html',
})
export class SettingsComponent {
  readonly chunk = chunk;
  readonly i18n = inject(TranslateService);

  /** Switch UI language. Persisted per-device by the service. */
  setLanguage(lang: string): void {
    void this.i18n.use(lang);
  }

  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  private router = inject(Router);
  readonly remote = inject(RemotePlaybackService);
  readonly preserve = inject(PreserveService);
  private ws = inject(PlaybackWsService);
  private mediaControls = inject(MediaControlsService);
  private confirm = inject(ConfirmService);
  readonly update = inject(UpdateService);
  readonly installPrompt = inject(InstallPromptService);
  private toast = inject(ToastService);
  readonly prefs = inject(UserPreferencesService);

  readonly serverConfig = inject(ServerConfigService);

  /** The Server section (current server + switch) only exists in the native
   * mobile shell — web is same-origin and desktop is its own server. */
  readonly isNativeApp = isNativePlatform();

  /** The Now Playing diagnostics panel only exists in the native iOS shell. */
  readonly isNativeIos = isIosNative();
  readonly nowPlayingDiag = signal<NowPlayingDiagnostics | null>(null);
  readonly nowPlayingDiagLoading = signal(false);

  /** "Change music folder" only exists in the Electron desktop shell. */
  readonly isElectron = isElectron();

  // TV overscan calibration (issue #389 family — see lib/tv-overscan.ts).
  readonly isTv = isTvUi();
  readonly overscanPresets = Object.keys(OVERSCAN_PRESETS) as OverscanPreset[];
  readonly overscanPreset = signal<OverscanPreset>(loadOverscanPreset());

  // Haptics (#1659): per device, shown only where something can be felt.
  readonly hapticsShown = hapticsAvailable();
  readonly hapticLevels = HAPTIC_LEVELS;
  readonly hapticLevel = hapticLevel;

  setHaptics(level: HapticLevel): void {
    setHapticLevel(level);
    // A sample of the new setting, so the choice is felt where it is made.
    haptic('commit');
  }

  setOverscan(preset: OverscanPreset): void {
    this.overscanPreset.set(preset);
    setOverscanPreset(preset);
  }
  readonly musicDirChanging = signal(false);
  /** Set once a folder is picked this session; the backend doesn't expose its current musicDir at runtime. */
  readonly musicDirChosen = signal<string | null>(null);
  /** Set when `setMusicDir` resolves `{ ok: false }` (e.g. the backend failed to boot against the new dir). */
  readonly musicDirError = signal<string | null>(null);

  readonly budgetOptions = BUDGET_OPTIONS;
  readonly autoPreserveOptions = AUTO_PRESERVE_OPTIONS;
  readonly themePresets = THEME_PRESETS;
  readonly myDeviceId = this.ws.getDeviceId();
  readonly version = inject(APP_VERSION);
  private readonly build = inject(APP_BUILD_INFO);
  readonly showChangelog = signal(false);
  readonly showLogoutDialog = signal(false);
  readonly cleanPreserveOnLogout = signal(false);
  readonly updateToastId = signal<string | null>(null);

  readonly deviceName = signal(this.ws.getDeviceName());
  readonly deviceNameSaved = signal(false);

  isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  async searchForUpdates(): Promise<void> {
    if (!this.update.checkAvailable()) return;
    try {
      const outcome = await this.update.checkForUpdate();
      if (outcome === 'unavailable') return;
      if (this.updateToastId()) this.toast.dismiss(this.updateToastId()!);
      const id = this.showUpdateToast(outcome);
      this.updateToastId.set(id);
    } catch {
      if (this.updateToastId()) this.toast.dismiss(this.updateToastId()!);
      const id = this.toast.show({
        message: this.i18n.t('settings.updateCheckFailed'),
        kind: 'error',
        duration: 4,
      });
      this.updateToastId.set(id);
    }
  }

  reloadToUpdate(): void {
    if (this.updateToastId()) this.toast.dismiss(this.updateToastId()!);
    void this.update.applyUpdate().catch(() => {
      this.toast.show({
        message: this.i18n.t('settings.updateInstallFailed'),
        kind: 'error',
        duration: 4,
      });
    });
  }

  private showUpdateToast(outcome: 'available' | 'up-to-date' | 'offline'): string {
    if (outcome === 'offline') {
      return this.toast.show({
        message: this.i18n.t('settings.updateOffline'),
        kind: 'error',
        duration: 5,
      });
    }
    if (outcome === 'available') {
      // A pending APK version means the native GitHub-release path found it:
      // the action downloads + opens the installer rather than reloading.
      const apkVersion = this.update.pendingApkVersion();
      // The strip already offers Reload, and one action belongs on one surface
      // (#1596). The toast then only answers the click.
      if (!apkVersion && this.update.updateAvailable()) {
        return this.toast.show({
          message: this.i18n.t('settings.updateAvailable'),
          kind: 'info',
          duration: 5,
        });
      }
      const id = this.toast.show({
        message: apkVersion
          ? this.i18n.t('settings.updateAvailableApk', { version: apkVersion })
          : this.i18n.t('settings.updateAvailable'),
        kind: 'info',
        duration: 8,
        actions: [
          {
            label: this.i18n.t(apkVersion ? 'settings.install' : 'settings.reload'),
            callback: () => this.reloadToUpdate(),
          },
          { label: this.i18n.t('settings.later'), callback: () => this.toast.dismiss(id) },
        ],
      });
      return id;
    }
    // The build, not only the version: an edge build reads the last release's
    // version, so "v0.8.119" alone cannot say which of two builds this is.
    const commit = this.build.shortCommit;
    return this.toast.show({
      message: commit
        ? this.i18n.t('settings.updateUpToDateBuild', { version: this.version, commit })
        : this.i18n.t('settings.updateUpToDate', { version: this.version }),
      kind: 'success',
      duration: 3,
    });
  }

  async refreshNowPlayingDiagnostics(): Promise<void> {
    this.nowPlayingDiagLoading.set(true);
    try {
      this.nowPlayingDiag.set(await this.mediaControls.getDiagnostics());
    } finally {
      this.nowPlayingDiagLoading.set(false);
    }
  }

  formatStorage(bytes: number): string {
    if (bytes >= UNLIMITED_BUDGET) return '∞';
    if (bytes < GB) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
    return `${(bytes / GB).toFixed(bytes % GB === 0 ? 0 : 1)} GB`;
  }

  usagePercent(): number {
    const budget = this.preserve.budget();
    if (budget <= 0) return 0;
    return Math.min(100, (this.preserve.totalUsage() / budget) * 100);
  }

  /**
   * Auto-preserve mode handler: it changes the mode, and nothing else.
   *
   * Turning it off used to prompt to delete every auto-saved track, and
   * declining the prompt aborted the toggle — so "stop downloading but keep
   * what I have" was unreachable, and the only way to stop the downloads was to
   * lose the offline library they had built (#1263). Deleting is its own
   * button now (`clearAutoSaved`), where it can be asked for rather than
   * suffered.
   */
  onAutoPreserveClick(value: AutoPreserveMode): void {
    this.preserve.setAutoPreserveMode(value);
  }

  /** Delete every auto-saved track. User-saved ones are never in this set. */
  async clearAutoSaved(): Promise<void> {
    const count = this.preserve.autoPreservedCount();
    if (count === 0) return;
    const ok = await this.confirm.ask(
      this.i18n.t(count === 1 ? 'settings.removeAutoSavedOne' : 'settings.removeAutoSavedOther', {
        count,
      }),
    );
    if (!ok) return;
    await this.preserve.removeAllAutoPreserved();
  }

  /** One-line explainer for the current auto-preserve mode. */
  autoPreserveExplain(): string {
    switch (this.preserve.autoPreserveMode()) {
      case 'off':
        return this.i18n.t('settings.autoPreserveExplainOff');
      case '1':
        return this.i18n.t('settings.autoPreserveExplain1');
      case '5':
        return this.i18n.t('settings.autoPreserveExplain5');
      case '20':
        return this.i18n.t('settings.autoPreserveExplain20');
      case 'full':
        return this.i18n.t('settings.autoPreserveExplainFull');
    }
  }

  logout(): void {
    if (this.preserve.totalUsage() > 0) {
      this.cleanPreserveOnLogout.set(false);
      this.showLogoutDialog.set(true);
    } else {
      this.auth.logout();
      this.router.navigateByUrl('/login');
    }
  }

  async confirmLogout(): Promise<void> {
    if (this.cleanPreserveOnLogout()) {
      await this.preserve.clearAll();
    }
    this.showLogoutDialog.set(false);
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }

  async toggleRemote(): Promise<void> {
    const enabled = !this.remote.outputAvailable();
    if (enabled) {
      const audio = document.querySelector('audio');
      if (audio && audio.paused) {
        try {
          await audio.play();
          audio.pause();
        } catch {
          /* ignore */
        }
      }
    }
    this.remote.setOutputAvailable(enabled);
  }

  readonly mosaicKinds = MOSAIC_KINDS;

  /** Stored in `MOSAIC_KINDS` order; the last chosen kind cannot be removed. */
  isLastMosaicKind(kind: MosaicKind): boolean {
    const chosen = this.prefs.mosaicKinds();
    return chosen.length === 1 && chosen[0] === kind;
  }

  keepLastMosaicKind(event: Event, kind: MosaicKind): void {
    if (this.isLastMosaicKind(kind)) event.preventDefault();
  }

  toggleMosaicKind(kind: MosaicKind): void {
    const chosen = this.prefs.mosaicKinds();
    const next = MOSAIC_KINDS.filter((k) =>
      k === kind ? !chosen.includes(k) : chosen.includes(k),
    );
    if (next.length > 0) this.prefs.patch({ mosaicKinds: next });
  }

  /** Get, then hear it (#1294): a per-user opt-out, default on. */
  toggleQueueAcquired(): void {
    this.prefs.patch({ queueAcquired: !this.prefs.queueAcquired() });
  }

  saveDeviceName(): void {
    if (!this.deviceName().trim()) return;
    this.ws.setDeviceName(this.deviceName().trim());
    this.deviceNameSaved.set(true);
  }

  /**
   * Opens the native folder picker and, on a real pick, persists it
   * desktop-side and restarts the sidecar so the backend re-boots scanning
   * the new directory (it's already running against the old one, unlike the
   * onboarding pick which persists without restarting).
   */
  async changeMusicFolder(): Promise<void> {
    const path = await pickDirectory();
    if (!path) return;
    this.musicDirChanging.set(true);
    this.musicDirError.set(null);
    try {
      const result = await setMusicDir(path, { restart: true });
      if (result.ok) {
        this.musicDirChosen.set(path);
      } else {
        this.musicDirError.set(result.error ?? this.i18n.t('settings.musicDirRestartFailed'));
      }
    } finally {
      this.musicDirChanging.set(false);
    }
  }

  /** Opens the OS file manager at the active sidecar log. No-op outside
   *  Electron — the button is Electron-gated in the template. */
  async revealLogs(): Promise<void> {
    await revealLogs();
  }

  /** Device-type glyph for the connected-devices list (issue: replace emoji
   *  with the shared SVG icon set for consistency with the rest of the app). */
  getDeviceIcon(device: { type: string; name: string }): IconName {
    if (device.type !== 'web') return 'speaker';
    return /iPhone|iPad|Android/i.test(device.name) ? 'smartphone' : 'monitor';
  }
}
