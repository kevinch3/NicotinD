import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, map, of } from 'rxjs';
import type { LibraryFilter, MosaicKind } from '@nicotind/core';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { PlayerService, type Track } from '../../services/player.service';
import { AuthService } from '../../services/auth.service';
import { ServerConfigService } from '../../services/server-config.service';
import { SetupService } from '../../services/setup.service';
import { NetworkStatusService } from '../../services/network-status.service';
import { PreserveService } from '../../services/preserve.service';
import { TranslateService } from '../../services/translate.service';
import { EntityMenuService, type EntityRef } from '../../services/entity-menu.service';
import { SongMenuService } from '../../services/song-menu.service';
import type { TrackAction } from '../../components/track-row/track-row.component';
import { LibraryApiService } from '../../services/api/library-api.service';
import { HistoryApiService } from '../../services/api/history-api.service';
import { PlaylistsApiService } from '../../services/api/playlists-api.service';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../../components/skeleton/skeleton.component';
import { placeholderGradient } from '../../components/cover-art/cover-art.component';
import { createPointerDrag } from '../../lib/pointer-drag';
import { haptic } from '../../lib/haptics';
import { measureBottomChromeInset } from '../../lib/player-chrome';
import { playableVibes } from '../../lib/vibe-availability';
import { EmptyLibraryComponent } from '../../components/empty-library/empty-library.component';
import { artistCover, coverSizeBucket, songCover } from '../../lib/cover-url';
import { CoverRevisionsService } from '../../services/cover-revisions.service';
import { toTrack, type BaseSong } from '../../lib/track-utils';
import { isTvUi } from '../../lib/platform';
import {
  attachOverflowReveals,
  browserRevealEnv,
  type OverflowReveal,
  type RevealEnv,
} from '../../lib/overflow-reveal';
import {
  LANE_MIX,
  albumToTile,
  artistToTile,
  assignToSlots,
  buildMosaicTiles,
  buildOfflineTiles,
  drawFrom,
  drawnKinds,
  drawnSlots,
  playWeights,
  songToTile,
  sizingReference,
  tileSize,
  type MosaicAction,
  type MosaicTile,
  type PlayWeights,
} from '../../lib/mosaic-tiles';
import { GAP, packMosaic, type PackedTile, type Packing } from '../../lib/mosaic-packing';
import {
  knightStep,
  medianStep,
  nearestSpot,
  spotKey,
  spotOnScreen,
  type PlaneSpot,
} from '../../lib/mosaic-follow';
import {
  NO_PREVIEW,
  PREVIEW_COUNT,
  focusRestScale,
  focusSide,
  PREVIEW_ROOM_PX,
  focusTagKey,
  rotateLead,
  tapIntent,
  type FocusPreview,
} from '../../lib/mosaic-focus';
import { MosaicFocusComponent } from './mosaic-focus.component';
import { TranslatePipe } from '../../pipes/translate.pipe';
import {
  CENTER_SCALE,
  TILE_BASE,
  decayVelocity,
  lockBreakPx,
  visiblePlacements,
  clampZoom,
  textLevel,
  wheelZoom,
  type Placement,
  type TextLevel,
} from '../../lib/mosaic-lens';
import { createPinch } from '../../lib/pinch';

/** Pointer travel, in px, above which a pointerup is a pan and not a tap. */
const TAP_SLOP_PX = 6;
/**
 * Camera px per pointer px. >1 makes the plane feel light under the finger;
 * divided by the fisheye's centre magnification, because a plane px at the
 * centre is CENTER_SCALE screen px and the content must track the finger.
 */
const PAN_GAIN = 1.2 / CENTER_SCALE;
/** How long a tapped tile takes to glide to the centre. */
const GLIDE_MS = 420;
/** How long a released, unbroken lock takes to spring back. */
const SPRING_BACK_MS = 200;
/**
 * The playing tile is sticky (#1638): until a drag covers `lockBreakPx` the
 * field only gives by this share of the finger's travel, and springs back on
 * release.
 */
const LOCK_GIVE = 0.25;

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/** How far in from the stage's sides and ends the "Now playing" chip sits, in px. */
const CHIP_EDGE_X = 76;
const CHIP_EDGE_Y = 36;

/** Hold duration that turns a press into the tile's menu. */
const LONG_PRESS_MS = 450;
/**
 * Shadow room, in px, each pooled tile keeps around its face (#1638).
 * `contain: strict` clips paint at the tile box, so the box is the packed face
 * plus this on every side; packing, spacing and hit-testing stay in face units.
 */
export const TILE_INSET = 7;
/** The hover ⋯ on a face (#1298): delegated, like every other tile event. */
const MORE_BUTTON =
  '<button type="button" class="mosaic-more" data-more aria-label="More options">' +
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>';

/** The one torus cell that shows the curated home tiles. */
const HOME_CELL = '0,0';
/** Discovery cells kept in memory; beyond this, stale cells are evicted. */
const MAX_CACHED_CELLS = 16;
/** A cell unseen for this many frames is fair game for eviction. */
const CELL_STALE_FRAMES = 60;
/** The hidden accessible list mirrors discovery, capped so it cannot grow forever. */
const DISCOVERED_LIST_CAP = 400;

/** As the entity menu's artist queue; the artist page pages further. */
const ARTIST_SONG_LIMIT = 200;

/** A discovery cell's face while its batch is in flight. */
const LOADING_FACE_HTML = '<div class="mosaic-face skeleton-block"></div>';

/**
 * Where the offline "Downloads" tile goes. `/library` force-selects its Songs
 * tab while offline, and that tab lists exactly the device-downloaded set —
 * so it *is* the downloads list here. `/get?tab=downloads` is the acquisition
 * feed, which needs the server and is useless in this state.
 */
const DOWNLOADS_PATH = '/library';

const clampPx = (v: number, min: number, max: number): number =>
  Math.round(Math.min(max, Math.max(min, v)));

const escapeHtml = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

interface PoolRecord {
  el: HTMLElement;
  transform: string;
  opacity: string;
  /** How much text the face shows at the current zoom (`textLevel`). */
  text: TextLevel;
  stamp: number;
  /** Content key last written into the element; '' when freshly acquired. */
  content: string;
  /** This copy shows what is playing: the ring is drawn on it. */
  playing: boolean;
}

/**
 * The copy of a tile that shows what is playing (docs/mosaic-follows-playback.md).
 * Set when the mosaic starts playback; each next song moves it a knight's move
 * away. `tile` is the face it shows whatever its slot holds there: pinned from
 * the start, because a discovery cell fills the same slot with another song
 * (#2054). `key` is that face's content key; the tapped tile keeps the key it
 * was drawn with, so starting playback does not redraw it.
 */
interface PlayingSpot {
  spot: PlaneSpot;
  trackId: string | null;
  tile: MosaicTile;
  key: string;
  html: string;
  /** Copies this radio already played on, so the walk does not double back. */
  visited: Set<string>;
}

/**
 * What a torus cell shows: 'loading' while its batch is in flight, a slot→tile
 * map once it lands, or 'base' — the home copy — when the fetch failed or the
 * library had nothing to give, so a bad network degrades to the old repeating
 * behaviour instead of a hole in the plane.
 */
type CellState = 'loading' | 'base' | Map<number, MosaicTile>;

interface TileContent {
  key: string;
  html: string;
  kind: string;
}

type EntityAction = Extract<MosaicAction, { type: 'album' | 'artist' }>;
type ListingAction = Extract<MosaicAction, { type: 'filter' | 'playlist' | 'album' | 'artist' }>;

/** The actions whose focused face lists what Play would start. */
const listsTracks = (a: MosaicAction): a is ListingAction =>
  a.type === 'filter' || a.type === 'playlist' || a.type === 'album' || a.type === 'artist';

/** The tile a tap brought forward (#2019), with everything its face shows resolved once. */
export interface FocusedTile {
  /** Fresh per focus, so a second tile mounts a new face rather than rebinding the first. */
  seq: number;
  tile: MosaicTile;
  /** Where the tapped face sat on screen, for the grow-in. */
  from: DOMRect | null;
  /** The face's side, in px: never smaller than the tile drawn at the centre. */
  side: number;
  /** The scale the face settles back to when it is let go. */
  rest: number;
  /** The tapped copy's centre on the plane: where Play anchors the field. */
  x: number;
  y: number;
  title: string;
  subtitle: string;
  background: string;
  gradientClass: string;
  emoji: string;
  tagKey: string | null;
  hasMenu: boolean;
}

/**
 * The landing: one infinite, pannable mosaic where **every tile starts a radio**.
 *
 * Composed from the sources the classic landing uses (keep the vibe, taste
 * breakers, recently played, curated playlists, vibe presets, top genres) —
 * collapsed into one surface with one verb, so tapping a cover always means
 * the same thing, and drawn by `LANE_MIX` rather than filled to the brim, so
 * the wall is neither your last session nor the same on every visit. The
 * classic landing's Resume card has no tile here: the mini-player already is
 * the one-tap continue. The classic landing lives on at /classic.
 *
 * The plane is a packed square patch repeated on a torus, viewed through an
 * orthographic lens (lib/mosaic-lens.ts). The geometry repeats; the content
 * does not: every torus cell except home fills the same slots with a fresh
 * random batch fetched the first time the cell is sighted, so panning keeps
 * surfacing new music instead of looping the same eighty tiles. The maths is
 * pure and unit-tested; this component owns only the DOM pool, the rAF loop,
 * the drag and the per-cell fetches.
 *
 * The loop writes element transforms and never a signal. The app is zoneless
 * (no zone.js dependency), so it costs no change detection and needs no
 * `runOutsideAngular`.
 *
 * Pull-to-refresh disables itself here: the layout gesture is gated on
 * `PullToRefreshService.hasHandler()` and this page registers no handler, so a
 * downward drag pans the mosaic instead of fighting the pull.
 */
@Component({
  selector: 'app-mosaic-home',
  standalone: true,
  imports: [
    SkeletonComponent,
    EmptyLibraryComponent,
    MosaicFocusComponent,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './mosaic-home.component.html',
})
export class MosaicHomeComponent implements OnInit {
  private player = inject(PlayerService);
  private api = inject(LibraryApiService);
  private history = inject(HistoryApiService);
  private playlistsApi = inject(PlaylistsApiService);
  private auth = inject(AuthService);
  private server = inject(ServerConfigService);
  private readonly coverRevisions = inject(CoverRevisionsService);
  private i18n = inject(TranslateService);
  private toast = inject(ToastService);
  private readonly entityMenu = inject(EntityMenuService);
  private readonly songMenu = inject(SongMenuService);
  private setup = inject(SetupService);
  private network = inject(NetworkStatusService);
  private preserve = inject(PreserveService);
  private router = inject(Router);
  private readonly prefs = inject(UserPreferencesService);
  /** A string, so an equal list from the server does not reload the field. */
  private readonly kindsKey = computed(() => this.prefs.mosaicKinds().join(','));
  /** The library has songs, but none of the chosen kinds has anything to show. */
  readonly nothingChosen = signal(false);

  private stageRef = viewChild<ElementRef<HTMLDivElement>>('stage');
  private chipRef = viewChild<ElementRef<HTMLButtonElement>>('nowChip');

  readonly loading = signal(true);
  readonly tiles = signal<MosaicTile[]>([]);
  readonly starting = signal<string | null>(null);
  readonly chromeInset = signal(0);
  /** A tile's menu is open: the field is veiled and that tile lifted above it. */
  readonly holding = signal(false);
  readonly tileInsetPx = `${TILE_INSET}px`;
  readonly isEmpty = computed(() => !this.loading() && this.tiles().length === 0);
  /** Tiles the discovery cells have surfaced, mirrored into the accessible list. */
  readonly discovered = signal<MosaicTile[]>([]);
  /** Device offline OR the server unreachable — both make the sources unusable. */
  readonly offline = computed(() => this.setup.isOffline());
  /** Now Playing is over the field: open, or lifted by the mini bar's drag. */
  private readonly sheetOver = computed(
    () => this.player.nowPlayingOpen() || this.player.nowPlayingLiftPx() > 0,
  );
  /** The sheet's slide back down (`duration-300` on its root). */
  static readonly SHEET_SLIDE_MS = 300;
  /** The rim blur stands down under the sheet (#1649): on at once, off only
   *  once the sheet has slid away, so it never fades in under the band. */
  readonly covered = signal(false);

  // --- The tile brought forward (#2019) ---
  readonly focused = signal<FocusedTile | null>(null);
  /** A list of zero or one, so the template's `@for` remounts the face per focus. */
  readonly focusedList = computed(() => {
    const f = this.focused();
    return f ? [f] : [];
  });
  readonly preview = signal<FocusPreview>(NO_PREVIEW);
  focusTop(side: number): string {
    return `calc((100% - ${this.chromeInset()}px) / 2 - ${side / 2}px)`;
  }
  private focusSeq = 0;
  private previewToken = 0;
  private previewPending: Promise<void> | null = null;
  /** A playlist's name, for the radio heading Play gives it. */
  private previewName = '';
  /** Ids a vibe or genre has already listed, so Shuffle draws others. */
  private previewShown = new Set<string>();

  /** Vibe titles are i18n keys; everything else is already a display string. */
  label(tile: MosaicTile): string {
    return tile.kind === 'vibe' ? this.i18n.t(tile.title) : tile.title;
  }

  // --- Camera + loop state (plain fields: written every frame, never rendered) ---
  private packing: Packing | null = null;
  private lensRadius = 600;
  private cx = 0;
  private cy = 0;
  private vx = 0;
  private vy = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private moved = 0;
  /** The scheduled frame's id, 0 when none is pending. */
  private raf = 0;
  /** Allowed to draw: the stage is on screen and the document visible. */
  private running = false;
  private stamp = 0;
  private live = new Map<string, PoolRecord>();
  private pool: HTMLElement[] = [];
  /** Rendered face markup by content key (`h:<id>` home, `<cell>:<id>` discovery). */
  private html = new Map<string, string>();
  private byId = new Map<number, PackedTile>();
  private reducedMotion = false;
  /** The name reveals (#1707) on each pooled element's current face, attached at rest. */
  private reveals = new Map<HTMLElement, OverflowReveal[]>();
  /** A face is rewritten whole, never its text in place, so no text observer per name. */
  private readonly revealEnv: RevealEnv = { ...browserRevealEnv(isTvUi), observeText: undefined };

  // --- Discovery cells ---
  private cells = new Map<string, CellState>();
  private cellStamp = new Map<string, number>();
  private weights: PlayWeights = playWeights(null);

  // --- Long press ---
  private pressTimer = 0;
  private suppressTap = false;
  /** The pooled element whose menu is open, if any. */
  private held: HTMLElement | null = null;
  /** A pan or its coast is under way; mirrored as `is-moving` on the stage. */
  private moving = false;

  // --- Centring + the sticky playing tile (#1638) ---
  /** The frame clock; a field so specs can drive glides deterministically. */
  private now = (): number => performance.now();
  private glide: { x0: number; y0: number; x1: number; y1: number; t0: number; ms: number } | null =
    null;
  /**
   * Where the tile that started playback sits, centred. While it is what is
   * playing the field holds it (see `lockHolds`); a drag past the detent lets go.
   */
  private anchor: { x: number; y: number; trackId: string | null } | null = null;
  /** This drag began on a holding lock and has not broken it yet. */
  private lockHeld = false;
  private lockX = 0;
  private lockY = 0;
  /** This drag's detent, from the stage size and the pointer that started it. */
  private lockBreak = 0;

  // --- The playing tile walks the field ---
  private playing: PlayingSpot | null = null;
  /** One knight step, in plane px: set per packing. */
  private stepPx = 0;
  /** The chip's last written state, so the loop writes it only when it changes. */
  private chipShown = false;
  private chipTitle = '';
  /** The direction a next song is thrown in; a field so specs can pin it. */
  private random = (): number => Math.random();

  // --- Connectivity ---
  /** Guards against a slow load landing after a newer one replaced it. */
  private loadToken = 0;
  private lastConnectivity: string | null = null;
  private lastKinds: string | null = null;

  /** The field's zoom (#2020). Not remembered: every visit starts at 100%. */
  private zoom = 1;
  private pinchFrom = 1;
  /** Two fingers zoom; one keeps panning. */
  private readonly pinch = createPinch({
    onStart: () => {
      this.pinchFrom = this.zoom;
      // The first finger was a pan until the second landed: end it without a
      // coast, and without the tap its release would otherwise make.
      this.drag.cancel();
      this.dragging = false;
      this.vx = 0;
      this.vy = 0;
      this.cancelPress();
      this.suppressTap = true;
      this.stageRef()?.nativeElement.classList.remove('cursor-grabbing');
      if (this.lockHeld && this.anchor) this.glideTo(this.anchor.x, this.anchor.y, SPRING_BACK_MS);
      this.lockHeld = false;
    },
    onChange: (ratio) => this.setZoom(this.pinchFrom * ratio),
  });

  /**
   * Zoom the field about the stage centre. Text holds its size: the stage
   * carries the inverse zoom, and each face's CSS clamps its type with it, so
   * no face is re-rendered while the wheel turns.
   */
  setZoom(zoom: number): void {
    const next = clampZoom(zoom);
    if (next === this.zoom) return;
    this.zoom = next;
    const stage = this.stageRef()?.nativeElement;
    if (stage) {
      stage.style.setProperty('--mosaic-inv', (1 / next).toFixed(4));
      stage.dataset['zoom'] = next.toFixed(2);
      stage.classList.toggle('is-zoomed-in', next > 1);
    }
    // In motion until the loop finds the field at rest: styles.css redraws the
    // tiles at their new size only then, not on every step of the wheel.
    this.setMoving(true);
    this.wake();
  }

  readonly drag = createPointerDrag({
    onStart: (e) => {
      this.dragging = true;
      this.moved = 0;
      this.suppressTap = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.vx = 0;
      this.vy = 0;
      this.glide = null;
      this.lockHeld = this.lockHolds();
      this.lockX = 0;
      this.lockY = 0;
      const stage = this.stageRef()?.nativeElement;
      this.lockBreak = lockBreakPx(
        Math.min(stage?.clientWidth ?? 0, stage?.clientHeight ?? 0),
        e.pointerType,
      );
      this.stageRef()?.nativeElement.classList.add('cursor-grabbing');
      this.wake();
      const tile = this.tileFromEvent(e);
      if (tile) this.schedulePress(tile, { x: e.clientX, y: e.clientY }, this.tileElement(e));
    },
    onMove: (e) => {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.moved > TAP_SLOP_PX) {
        this.cancelPress();
        this.setMoving(true);
        this.blurFocus();
      }
      // Zoomed in, a plane px is more screen px: the content still tracks the finger.
      const gain = PAN_GAIN / this.zoom;
      if (this.lockHeld && this.anchor) {
        this.lockX += dx;
        this.lockY += dy;
        if (Math.hypot(this.lockX, this.lockY) < this.lockBreak) {
          // Held: the field gives a little under the finger, nothing more.
          this.cx = this.anchor.x - this.lockX * gain * LOCK_GIVE;
          this.cy = this.anchor.y - this.lockY * gain * LOCK_GIVE;
          this.vx = 0;
          this.vy = 0;
          this.wake();
          return;
        }
        // Broken free: pan on from where the give left it, unanchored.
        this.lockHeld = false;
        this.anchor = null;
      }
      this.cx -= dx * gain;
      this.cy -= dy * gain;
      this.vx = -dx * gain;
      this.vy = -dy * gain;
      this.wake();
    },
    onEnd: () => {
      this.dragging = false;
      if (this.lockHeld && this.anchor) {
        this.lockHeld = false;
        this.glideTo(this.anchor.x, this.anchor.y, SPRING_BACK_MS);
      }
      this.wake(); // coast out on the release velocity
      this.cancelPress();
      this.stageRef()?.nativeElement.classList.remove('cursor-grabbing');
    },
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.reducedMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Repack whenever the tile set changes; the stage element is available by
    // then because tiles only arrive after the first render.
    effect(() => {
      this.tiles();
      queueMicrotask(() => this.repack());
    });

    // Whatever closes the menu (Escape, an outside tap, Back, running an item)
    // lets the held tile down. A menu replaced by another never reads null
    // here, which is why markHeld moves the lift itself.
    effect(() => {
      if (this.entityMenu.state() === null) this.markHeld(null);
    });

    effect((onCleanup) => {
      if (this.sheetOver()) {
        this.covered.set(true);
        untracked(() => this.blurFocus());
        return;
      }
      if (!untracked(this.covered)) return;
      const t = setTimeout(() => this.covered.set(false), MosaicHomeComponent.SHEET_SLIDE_MS);
      onCleanup(() => clearTimeout(t));
    });

    // The next song takes a tile a knight's move away, and the ring goes with it.
    effect(() => {
      const track = this.player.currentTrack();
      untracked(() => this.onTrackChange(track));
    });

    // Rebuild the mosaic when connectivity changes, in either direction: lose
    // the network mid-session and the field becomes the downloaded set, regain
    // it and the real sources come back.
    //
    // `reconnects` is tracked ALONGSIDE `isOffline` rather than instead of it,
    // because signals coalesce: a fast offline→online pair flushes a single
    // run carrying only the final value, so the edge is invisible to a diff of
    // `isOffline` on its own (see network-status.service.ts).
    effect(() => {
      const key = `${this.setup.isOffline()}:${this.network.reconnects()}`;
      if (this.lastConnectivity === null) {
        this.lastConnectivity = key; // creation pass; ngOnInit owns the first load
        return;
      }
      if (key === this.lastConnectivity) return;
      this.lastConnectivity = key;
      void this.load();
    });

    // The server's preference can arrive after the first load.
    effect(() => {
      const key = this.kindsKey();
      const changed = this.lastKinds !== null && key !== this.lastKinds;
      this.lastKinds = key;
      if (changed) untracked(() => void this.load());
    });

    // The loop, and everything that starts or stops it.
    effect((onCleanup) => {
      const stage = this.stageRef()?.nativeElement;
      if (!stage) return;

      const start = (): void => {
        if (this.running) return;
        this.running = true;
        this.wake();
      };
      const stop = (): void => {
        this.running = false;
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      };

      // Repack on resize: tile size is derived from the stage's short side, so
      // a rotation or window resize invalidates the whole packing.
      const ro = new ResizeObserver(() => {
        this.chromeInset.set(measureBottomChromeInset());
        this.repack();
      });
      ro.observe(stage);

      // Never animate a stage nobody is looking at.
      const io = new IntersectionObserver(
        (entries) => (entries[0].isIntersecting ? start() : stop()),
        {
          threshold: 0,
        },
      );
      io.observe(stage);

      const onVisibility = (): void => (document.hidden ? stop() : start());
      document.addEventListener('visibilitychange', onVisibility);

      const onClick = (e: MouseEvent): void => this.onStageClick(e);
      stage.addEventListener('click', onClick);
      // Right-click is the desktop door into a tile's menu (#1298).
      const onContextMenu = (e: MouseEvent): void => this.onStageContextMenu(e);
      stage.addEventListener('contextmenu', onContextMenu);
      // The wheel zooms (#2020). Not passive: the page must not scroll or
      // browser-zoom under a wheel that the field has taken.
      const onWheel = (e: WheelEvent): void => {
        e.preventDefault();
        this.setZoom(wheelZoom(this.zoom, e));
      };
      stage.addEventListener('wheel', onWheel, { passive: false });

      start();
      onCleanup(() => {
        stop();
        ro.disconnect();
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        stage.removeEventListener('click', onClick);
        stage.removeEventListener('contextmenu', onContextMenu);
        stage.removeEventListener('wheel', onWheel);
        this.pinch.destroy();
      });
    });

    destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.running = false;
      this.cancelPress();
      this.dropAllReveals();
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  /**
   * Build the field for whichever state we are in. The token guards the swap:
   * an online load started before the network dropped must not land on top of
   * the offline set that replaced it.
   */
  private async load(): Promise<void> {
    const token = ++this.loadToken;
    this.blurFocus();
    const next = this.setup.isOffline()
      ? { tiles: await this.offlineTiles(), nothingChosen: false }
      : await this.onlineTiles();
    if (token !== this.loadToken) return;
    this.nothingChosen.set(next.nothingChosen);
    this.tiles.set(next.tiles);
    this.loading.set(false);
  }

  /**
   * The downloaded set, read straight out of IndexedDB — no token, no network,
   * nothing that can fail because the server is gone.
   */
  private async offlineTiles(): Promise<MosaicTile[]> {
    await this.preserve.refreshList();
    return buildOfflineTiles(this.preserve.preservedTracks(), DOWNLOADS_PATH);
  }

  /**
   * Load every source. Each lane degrades independently — one failing endpoint
   * must cost its own tiles, not the whole mosaic.
   */
  private async onlineTiles(): Promise<{ tiles: MosaicTile[]; nothingChosen: boolean }> {
    const kinds = this.prefs.mosaicKinds();
    const slots = drawnSlots(kinds);
    // A kind that was not chosen costs no request.
    const want = (k: MosaicKind): boolean => kinds.includes(k);
    const [hasSongs, recentPlays, tasteBreakers, playlistsRes, genres, stats, albums, artists] =
      await Promise.all([
        // Does the library hold anything at all (#1739)? Null on failure: a failed
        // request must not be mistaken for an empty library.
        firstValueFrom(
          this.api.getAllSongs(1).pipe(
            map((songs) => songs.length > 0),
            catchError(() => of(null)),
          ),
        ),
        want('song')
          ? firstValueFrom(
              this.history.getRecentPlays(LANE_MIX.recent.pool).pipe(catchError(() => of([]))),
            )
          : Promise.resolve([]),
        // The whole song budget, not just the breakers' share: with no history
        // the other two lanes are empty and this one has to fill the field.
        want('song')
          ? firstValueFrom(this.api.getRandomSongs(slots).pipe(catchError(() => of([]))))
          : Promise.resolve([]),
        want('playlist')
          ? firstValueFrom(
              this.playlistsApi.getPlaylists().pipe(catchError(() => of({ playlists: [] }))),
            )
          : Promise.resolve({ playlists: [] }),
        want('genre')
          ? firstValueFrom(this.api.getGenres().pipe(catchError(() => of([]))))
          : Promise.resolve([]),
        firstValueFrom(this.history.getStats('all').pipe(catchError(() => of(null)))),
        want('album')
          ? firstValueFrom(this.api.getAlbums('random', slots).pipe(catchError(() => of([]))))
          : Promise.resolve([]),
        want('artist')
          ? firstValueFrom(this.api.getArtists().pipe(catchError(() => of([]))))
          : Promise.resolve([]),
      ]);

    // A library with no songs gets the first-run empty state, not a field of
    // radio tiles that would each play nothing (#1739).
    if (hasSongs === false) return { tiles: [], nothingChosen: false };

    // Keep-the-vibe is seeded by the recent plays, so it can only run second.
    // The whole pool seeds it, not the ten that win the draw: the vibe is of
    // what was listened to, and the seeds are excluded from the answer anyway.
    const seedIds = recentPlays.map((p) => p.songId);
    // Only the vibes something in the library matches (#1739); probed alongside
    // keep-the-vibe rather than after it.
    const [keepVibe, vibes] = await Promise.all([
      seedIds.length
        ? firstValueFrom(
            this.api.getListRadio(seedIds, LANE_MIX.keepVibe.pool).pipe(catchError(() => of([]))),
          )
        : Promise.resolve([]),
      want('vibe') ? playableVibes(this.api) : Promise.resolve([]),
    ]);

    // The discovery cells score their batches with the same personal weights.
    this.weights = playWeights(stats);

    // With nothing drawn at random, genres and playlists have the whole field.
    const cap = (usual: number): number => (slots === 0 ? LANE_MIX.songSlots : usual);
    const tiles = buildMosaicTiles({
      kinds,
      albums,
      artists,
      keepVibe,
      tasteBreakers,
      recentPlays,
      vibes,
      playlists: playlistsRes.playlists.filter((p) => p.kind === 'curated').slice(0, cap(10)),
      genres: genres.slice(0, cap(8)),
      stats,
    });
    return { tiles, nothingChosen: tiles.length === 0 };
  }

  /**
   * Fetch one discovery cell's batch. Sized to the patch so a full cell can
   * fill every slot; a failure or an empty answer falls back to the home copy
   * ('base'), never to a retry loop — the cell retries only after eviction.
   */
  private async loadCell(cell: string): Promise<void> {
    const packing = this.packing;
    if (!packing) return;
    const batch = await this.discoveryBatch(packing.tiles.length);
    // Stale: the field was repacked, or the cell evicted, while in flight.
    if (this.packing !== packing || this.cells.get(cell) !== 'loading') return;
    // A resting mosaic draws no frames, so the batch landing has to ask for one.
    if (!batch.length) {
      this.cells.set(cell, 'base');
      this.wake();
      return;
    }
    const slots = assignToSlots(packing.tiles, batch);
    this.cells.set(cell, slots);
    this.appendDiscovered(slots);
    this.wake();
  }

  /**
   * A cell's random draw from the chosen kinds. Genres, playlists and vibes are
   * finite sets with nothing to discover, so choosing only those yields none and
   * the cell repeats the home patch.
   */
  private async discoveryBatch(size: number): Promise<MosaicTile[]> {
    const drawn = drawnKinds(this.prefs.mosaicKinds());
    const each = Math.ceil(size / drawn.length);
    const batches = await Promise.all(
      drawn.map(async (kind): Promise<MosaicTile[]> => {
        if (kind === 'song') {
          const songs = await firstValueFrom(
            this.api.getRandomSongs(each).pipe(catchError(() => of([]))),
          );
          return songs.map((s) => songToTile(s, this.weights));
        }
        if (kind === 'album') {
          const albums = await firstValueFrom(
            this.api.getAlbums('random', each).pipe(catchError(() => of([]))),
          );
          return albums.map((a) => albumToTile(a, this.weights));
        }
        const artists = await firstValueFrom(this.api.getArtists().pipe(catchError(() => of([]))));
        return drawFrom(artists, each, this.random).map((a) => artistToTile(a, this.weights));
      }),
    );
    return batches.flat();
  }

  /** Mirror a cell's new tiles into the accessible list, deduped and capped. */
  private appendDiscovered(slots: Map<number, MosaicTile>): void {
    const known = new Set<string>();
    for (const t of this.tiles()) known.add(t.key);
    for (const t of this.discovered()) known.add(t.key);
    const fresh = [...slots.values()].filter((t) => !known.has(t.key));
    if (fresh.length) {
      this.discovered.update((d) => [...d, ...fresh].slice(-DISCOVERED_LIST_CAP));
    }
  }

  // -------------------------------------------------------------------------
  // Actions — every one of them starts a radio
  // -------------------------------------------------------------------------

  async start(tile: MosaicTile, focused = false): Promise<void> {
    // The one tile that navigates rather than plays, so it skips the playback
    // busy-guard and never opens Now Playing.
    if (tile.action.type === 'route') {
      void this.router.navigateByUrl(tile.action.path);
      return;
    }
    if (this.starting()) return;
    this.starting.set(tile.key);
    try {
      switch (tile.action.type) {
        case 'song':
          this.player.startRadio(tile.action.track);
          break;
        case 'playlist':
          await this.startPlaylistRadio(tile.action.playlistId);
          break;
        case 'filter':
          await this.startFilterRadio(tile.action.filter);
          break;
        case 'album':
        case 'artist':
          await this.startEntityRadio(tile.action);
          break;
        case 'offline':
          this.playDownloaded(tile.action.track);
          break;
      }
      // The mosaic answers a tap by centring the tile, not by raising the
      // sheet over it (#1638); the mini-player is still one tap away.
      if (!focused) this.focusTile(tile);
    } catch {
      this.toast.show({ message: "Couldn't start radio — try again", kind: 'error' });
    } finally {
      this.starting.set(null);
    }
  }

  private async startFilterRadio(filter: LibraryFilter): Promise<void> {
    const songs = await firstValueFrom(this.api.getFilterRadio(filter, [], 20));
    if (!songs.length) {
      this.toast.show({ message: 'No tracks match that vibe yet', kind: 'info' });
      return;
    }
    this.player.startRadioWithFilter(
      songs.map((s) => toTrack(s)),
      filter,
    );
  }

  /** An album's or artist's radio, anchored on its own songs like the menu's. */
  private async startEntityRadio(a: EntityAction): Promise<void> {
    const tracks = await this.entityTracks(a);
    if (!tracks.length) {
      this.toast.show({ message: 'Nothing to play there yet', kind: 'info' });
      return;
    }
    this.player.startRadioWithTracks(tracks, { seedIds: tracks.map((t) => t.id), name: a.name });
  }

  private async entityTracks(a: EntityAction): Promise<Track[]> {
    if (a.type === 'album') {
      const album = await firstValueFrom(this.api.getAlbum(a.albumId));
      return (album.song as BaseSong[]).map((s) => toTrack(s, a.name));
    }
    const songs = await firstValueFrom(this.api.getArtistSongs(a.artistId, ARTIST_SONG_LIMIT));
    return songs.map((s) => toTrack(s));
  }

  /**
   * Play a downloaded track with the whole downloaded set as its queue — the
   * same verb and `saved-offline` context the Library's offline Songs tab
   * uses, so playback continues through the rest of the device's music instead
   * of stopping dead at one track.
   */
  private playDownloaded(track: Track): void {
    const tracks = this.preserve.preservedTracks().map((t) => toTrack(t));
    const index = tracks.findIndex((t) => t.id === track.id);
    if (index < 0) {
      this.player.playSingle(track);
      return;
    }
    this.player.playWithContext(tracks, index, { type: 'saved-offline', name: 'Downloaded' });
  }

  private async startPlaylistRadio(playlistId: string): Promise<void> {
    const detail = await firstValueFrom(this.playlistsApi.getPlaylist(playlistId));
    if (!detail.songs.length) {
      this.toast.show({ message: 'That playlist is empty', kind: 'info' });
      return;
    }
    const ids = detail.songs.map((s) => s.id);
    // Anchored on the playlist (#1277): the top-up keeps to its vibe and the
    // heading keeps its name, rather than following whatever track is playing.
    this.player.startRadioWithTracks(
      detail.songs.map((s) => toTrack(s)),
      {
        seedIds: ids,
        name: detail.name,
      },
    );
  }

  /**
   * Delegated tap handling. One listener beats re-binding a handler onto every
   * element as it cycles through the pool — and the pool is the reason a tile's
   * own `onclick` would go stale.
   *
   * The slop test is load-bearing: without it every attempt to pan the mosaic
   * ends in a pointerup on a tile and starts a radio. The suppress flag is the
   * same idea for a long press: the release that follows the hold must not
   * start a radio under the sheet it just opened.
   */
  private onStageClick(e: MouseEvent): void {
    if (this.suppressTap) {
      this.suppressTap = false;
      // The release after a hold: the menu it opened must not be closed by
      // the host's document-level outside-click as this click bubbles up.
      e.stopPropagation();
      return;
    }
    // The hover ⋯ inside a face opens the menu anchored to itself.
    const more = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-more]');
    if (more) {
      e.stopPropagation();
      const tile = this.tileFromEvent(e);
      const actions = tile ? this.tileActions(tile) : [];
      if (actions.length > 0) {
        this.markHeld(this.tileElement(e));
        this.entityMenu.open({ actions, anchor: more });
      }
      return;
    }
    const tile = this.tileFromEvent(e);
    switch (tapIntent(tile, this.focused()?.tile.key ?? null, this.moved, TAP_SLOP_PX)) {
      case 'focus':
        if (tile) this.focus(tile, this.tileElement(e));
        break;
      case 'navigate':
        if (tile) void this.start(tile);
        break;
      case 'blur':
        this.blurFocus();
        break;
    }
  }

  /** The plane centre of the exact copy that was tapped. */
  private copyCentre(el: HTMLElement): { x: number; y: number } | null {
    const packed = this.byId.get(Number(el.dataset['tileId']));
    const W = this.packing?.W;
    if (!packed || !W) return null;
    const [i, j] = (el.dataset['cell'] ?? HOME_CELL).split(',').map(Number);
    return { x: packed.x + i * W, y: packed.y + j * W };
  }

  /** The plane centre of the home copy of a tile nearest the camera. */
  private nearestCopy(tile: MosaicTile): { x: number; y: number } | null {
    const packing = this.packing;
    const packed = packing?.tiles.find((p) => p.tile.key === tile.key);
    if (!packing || !packed) return null;
    const W = packing.W;
    const i = Math.round((this.cx - packed.x) / W);
    const j = Math.round((this.cy - packed.y) / W);
    return { x: packed.x + i * W, y: packed.y + j * W };
  }

  /** From the accessible list: centre the nearest copy of the tile it started. */
  private focusTile(tile: MosaicTile): void {
    const at = this.nearestCopy(tile);
    if (at) this.anchorOn(at.x, at.y, tile);
  }

  // -------------------------------------------------------------------------
  // The tile brought forward (#2019): a tap centres it, only its Play starts it
  // -------------------------------------------------------------------------

  focus(tile: MosaicTile, el: HTMLElement | null): void {
    const at = (el && this.copyCentre(el)) ?? this.nearestCopy(tile);
    // The centre is this tile's now; a playing tile no longer holds it.
    this.anchor = null;
    if (at) this.glideTo(at.x, at.y, GLIDE_MS);
    const a = tile.action;
    const track = a.type === 'song' || a.type === 'offline' ? a.track : null;
    const gradient =
      tile.kind === 'vibe' || tile.kind === 'downloads'
        ? `bg-gradient-to-br ${tile.gradient ?? ''} text-white`
        : tile.kind === 'genre'
          ? 'bg-theme-surface-2 text-theme-secondary'
          : '';
    const stage = this.stageRef()?.nativeElement;
    const packed =
      (el && this.byId.get(Number(el.dataset['tileId']))) ??
      this.packing?.tiles.find((p) => p.tile.key === tile.key);
    const drawn = (packed?.size ?? 0) * CENTER_SCALE * this.zoom;
    const side = focusSide(
      { w: stage?.clientWidth ?? 0, h: stage?.clientHeight ?? 0 },
      drawn,
      listsTracks(a) ? PREVIEW_ROOM_PX : 0,
    );
    this.focused.set({
      seq: ++this.focusSeq,
      tile,
      from: (el?.firstElementChild ?? el)?.getBoundingClientRect() ?? null,
      side,
      rest: focusRestScale(side, drawn),
      x: at?.x ?? this.cx,
      y: at?.y ?? this.cy,
      title: this.label(tile),
      subtitle: track?.album ? `${tile.subtitle} · ${track.album}` : tile.subtitle,
      background: gradient ? '' : this.faceBackground(tile, side),
      gradientClass: gradient,
      emoji: tile.emoji ?? '',
      tagKey: focusTagKey(tile),
      hasMenu: this.tileActions(tile).length > 0,
    });
    this.previewShown.clear();
    this.previewPending = this.loadPreview(tile, []);
  }

  blurFocus(): void {
    if (this.focused() === null) return;
    this.previewToken++;
    this.previewPending = null;
    this.previewShown.clear();
    this.focused.set(null);
    this.preview.set(NO_PREVIEW);
  }

  /**
   * List what an album, artist, playlist, genre or vibe would start with. The token drops a
   * fetch that lands after the focus moved on.
   */
  private async loadPreview(tile: MosaicTile, exclude: string[]): Promise<void> {
    const token = ++this.previewToken;
    const a = tile.action;
    if (!listsTracks(a)) {
      this.preview.set(NO_PREVIEW);
      return;
    }
    this.preview.set({ status: 'loading', tracks: [] });
    try {
      let tracks: Track[];
      // Stored only with the tracks it names, so a stale request cannot rename them.
      let name = this.previewName;
      if (a.type === 'filter') {
        let songs = await firstValueFrom(this.api.getFilterRadio(a.filter, exclude, 20));
        if (songs.length === 0 && exclude.length > 0) {
          // Every track has had its turn: start the draw over.
          if (token !== this.previewToken) return;
          this.previewShown.clear();
          songs = await firstValueFrom(this.api.getFilterRadio(a.filter, [], 20));
        }
        tracks = songs.map((s) => toTrack(s));
      } else if (a.type === 'playlist') {
        const detail = await firstValueFrom(this.playlistsApi.getPlaylist(a.playlistId));
        name = detail.name;
        tracks = detail.songs.map((s) => toTrack(s));
      } else {
        name = a.name;
        tracks = await this.entityTracks(a);
      }
      if (token !== this.previewToken) return;
      this.previewName = name;
      this.showPreview(tracks);
    } catch {
      if (token !== this.previewToken) return;
      this.blurFocus();
      this.toast.show({ message: "Couldn't start radio — try again", kind: 'error' });
    }
  }

  private showPreview(tracks: Track[]): void {
    for (const t of tracks.slice(0, PREVIEW_COUNT)) this.previewShown.add(t.id);
    this.preview.set(tracks.length ? { status: 'ready', tracks } : { status: 'empty', tracks: [] });
  }

  async shuffleFocused(): Promise<void> {
    const f = this.focused();
    if (!f || this.preview().status !== 'ready') return;
    // A fixed list rotates; only a filter has more to draw from the server.
    if (f.tile.action.type !== 'filter') {
      this.showPreview(rotateLead(this.preview().tracks));
      return;
    }
    this.previewPending = this.loadPreview(f.tile, [...this.previewShown]);
    await this.previewPending;
  }

  /** Start what the tile brought forward lists, then hand the centre back to it as the playing tile. */
  async playFocused(): Promise<void> {
    const f = this.focused();
    if (!f || this.starting()) return;
    this.starting.set(f.tile.key);
    try {
      await this.previewPending;
      if (this.focused() !== f) return;
      const a = f.tile.action;
      const tracks = this.preview().tracks;
      switch (a.type) {
        case 'song':
          this.player.startRadio(a.track);
          break;
        case 'offline':
          this.playDownloaded(a.track);
          break;
        case 'filter':
          if (!tracks.length) return;
          this.player.startRadioWithFilter(tracks, a.filter);
          break;
        case 'playlist':
        case 'album':
        case 'artist':
          if (!tracks.length) return;
          this.player.startRadioWithTracks(tracks, {
            seedIds: tracks.map((t) => t.id),
            name: this.previewName,
          });
          break;
        default:
          return;
      }
      this.anchorOn(f.x, f.y, f.tile);
      this.blurFocus();
    } catch {
      this.toast.show({ message: "Couldn't start radio — try again", kind: 'error' });
    } finally {
      this.starting.set(null);
    }
  }

  openFocusedMenu(anchor: HTMLElement): void {
    const f = this.focused();
    const actions = f ? this.tileActions(f.tile) : [];
    if (actions.length > 0) this.entityMenu.open({ actions, anchor });
  }

  private anchorOn(x: number, y: number, tile: MosaicTile): void {
    const a = tile.action;
    const trackId = a.type === 'song' || a.type === 'offline' ? a.track.id : null;
    this.anchor = { x, y, trackId };
    this.glideTo(x, y, GLIDE_MS);
    this.beginWalk(x, y, tile);
  }

  /**
   * The mosaic just started playback from the copy at (x, y): that copy wears
   * the ring, and the walk starts there. Read the track after the player call,
   * which sets it synchronously, so the seed is never mistaken for a next song.
   */
  private beginWalk(x: number, y: number, tile: MosaicTile): void {
    const packing = this.packing;
    const spot = packing && nearestSpot(packing.tiles, packing.W, x, y);
    if (!spot) return;
    const prev = this.playing;
    const same = prev !== null && spotKey(prev.spot) === spotKey(spot);
    const cell = `${spot.i},${spot.j}`;
    const packed = this.byId.get(spot.id);
    // The key the copy is drawn with, only when it already shows this tile:
    // from the accessible list the nearest copy may be holding another song.
    const drawn = packed && this.tileAt(packed, cell)?.key === tile.key;
    this.playing = {
      spot,
      trackId: this.player.currentTrack()?.id ?? null,
      tile: same ? prev.tile : tile,
      key: same
        ? prev.key
        : drawn
          ? cell === HOME_CELL
            ? `h:${spot.id}`
            : `${cell}:${spot.id}`
          : tile.key,
      html: same ? prev.html : '',
      visited: new Set([spotKey(spot)]),
    };
    this.wake();
  }

  /**
   * A new song: it takes the tile a knight's move away, and the tile it left
   * goes back to what it was. The camera follows only while the playing tile
   * is on screen and nothing is brought forward; otherwise it stays where the
   * listener took it, and the chip points the way back.
   */
  private onTrackChange(track: Track | null): void {
    const p = this.playing;
    const packing = this.packing;
    const stage = this.stageRef()?.nativeElement;
    if (!p || !track || !packing || !stage || track.id === p.trackId) return;
    const placements = visiblePlacements(
      packing.tiles,
      { x: this.cx, y: this.cy },
      { w: stage.clientWidth, h: stage.clientHeight },
      packing.W,
      this.lensRadius,
      this.zoom,
    );
    const follow = this.focused() === null && spotOnScreen(placements, p.spot);
    const next = knightStep(packing.tiles, packing.W, p.spot, this.stepPx, this.random, p.visited);
    if (!next) return;
    p.visited.add(spotKey(next));
    const tile = this.trackTile(track);
    this.playing = { ...p, spot: next, trackId: track.id, tile, key: tile.key, html: '' };
    if (follow) {
      this.anchor = { x: next.x, y: next.y, trackId: track.id };
      this.glideTo(next.x, next.y, GLIDE_MS);
    } else {
      // A lock left behind would spring the field back to a tile that no longer plays.
      this.anchor = null;
      this.wake();
    }
  }

  /** The chip: bring the playing tile back, on the copy nearest where the listener is. */
  returnToPlaying(): void {
    const p = this.playing;
    const packing = this.packing;
    if (!p || !packing) return;
    const packed = this.byId.get(p.spot.id);
    if (!packed) return;
    const spot = nearestSpot([packed], packing.W, this.cx, this.cy) ?? p.spot;
    p.visited.add(spotKey(spot));
    this.playing = { ...p, spot };
    this.blurFocus();
    this.anchor = { x: spot.x, y: spot.y, trackId: p.trackId };
    this.glideTo(spot.x, spot.y, GLIDE_MS);
  }

  /** The face a next song wears: a song tile, offline when the field is the downloaded set. */
  private trackTile(track: Track): MosaicTile {
    return {
      key: `playing:${track.id}`,
      kind: 'song',
      title: track.title,
      subtitle: track.artist,
      score: 0,
      action: this.offline() ? { type: 'offline', track } : { type: 'song', track },
      coverArt: track.coverArt,
      albumId: track.albumId,
      coverRev: track.coverRev,
    };
  }

  /** What the playing copy shows instead of its own tile, if it is this one. */
  private playingFaceAt(p: PackedTile, cell: string): MosaicTile | null {
    const s = this.playing;
    if (!s || s.spot.id !== p.id || `${s.spot.i},${s.spot.j}` !== cell) return null;
    return s.tile;
  }

  /**
   * The anchored tile holds the field while it is what is playing: the seed
   * song itself for a song tile, any playback for a radio a vibe, genre or
   * playlist tile started (those have no single track to compare).
   */
  private lockHolds(): boolean {
    const a = this.anchor;
    if (!a || !this.player.isPlaying()) return false;
    return a.trackId === null || this.player.currentTrack()?.id === a.trackId;
  }

  private glideTo(x: number, y: number, ms: number): void {
    this.vx = 0;
    this.vy = 0;
    if (this.reducedMotion) {
      this.cx = x;
      this.cy = y;
      this.glide = null;
    } else {
      this.glide = { x0: this.cx, y0: this.cy, x1: x, y1: y, t0: this.now(), ms };
      this.setMoving(true);
    }
    this.wake();
  }

  /** The stage's pointerdown: a press on a face's ⋯ is the button's, not a pan or a hold. */
  onStagePointerDown(e: PointerEvent): void {
    if ((e.target as HTMLElement | null)?.closest('[data-more]')) return;
    // A second finger makes a pinch; the finger a pinch leaves behind is spent.
    if (this.pinch.down(e) || this.pinch.active()) return;
    this.drag.start(e);
  }

  private onStageContextMenu(e: MouseEvent): void {
    const tile = this.tileFromEvent(e);
    if (!tile) return;
    const actions = this.tileActions(tile);
    if (actions.length === 0) return;
    e.preventDefault();
    this.markHeld(this.tileElement(e));
    this.entityMenu.open({ actions, at: { x: e.clientX, y: e.clientY } });
  }

  /**
   * A tile's menu (#1298), one source per kind: a song tile draws the song
   * menu (Song info included — the old hold-for-info is an item of it), a
   * playlist or genre tile the entity menu, a vibe just its one verb. The
   * downloads shortcut and an offline tile have nothing to add.
   */
  tileActions(tile: MosaicTile): TrackAction[] {
    const a = tile.action;
    switch (a.type) {
      case 'song':
        return this.songMenu.build(a.track);
      case 'playlist':
        return this.entityMenu.build({ kind: 'playlist', id: a.playlistId, name: tile.title });
      case 'album':
        return this.entityMenu.build({ kind: 'album', id: a.albumId, name: a.name });
      case 'artist':
        return this.entityMenu.build({ kind: 'artist', id: a.artistId, name: a.name });
      case 'filter': {
        if (tile.kind === 'genre') {
          const ref: EntityRef = { kind: 'genre', value: a.filter.genres?.[0] ?? tile.title };
          return this.entityMenu.build(ref);
        }
        return [
          {
            label: 'Start radio',
            labelKey: 'entityMenu.startRadio',
            action: () => void this.start(tile),
          },
        ];
      }
      default:
        return [];
    }
  }

  /** The pooled element an event landed in. */
  private tileElement(e: Event): HTMLElement | null {
    return (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tile-id]') ?? null;
  }

  /** The tile an event landed on, resolved through the cell's content mapping. */
  private tileFromEvent(e: Event): MosaicTile | null {
    const el = this.tileElement(e);
    if (!el) return null;
    const packed = this.byId.get(Number(el.dataset['tileId']));
    if (!packed) return null;
    const cell = el.dataset['cell'] ?? HOME_CELL;
    return this.playingFaceAt(packed, cell) ?? this.tileAt(packed, cell);
  }

  /** The tile a slot's copy in a cell holds, before any playing face is put over it. */
  private tileAt(packed: PackedTile, cell: string): MosaicTile | null {
    if (cell === HOME_CELL) return packed.tile;
    const state = this.cells.get(cell);
    if (state === 'base') return packed.tile;
    if (state instanceof Map) return state.get(packed.id) ?? null;
    return null; // still loading — a placeholder face is not activatable
  }

  // -------------------------------------------------------------------------
  // Long press → the tile's menu
  // -------------------------------------------------------------------------

  /** A still hold opens the tile's menu at the finger (#1298), and eats the release's tap. */
  private schedulePress(
    tile: MosaicTile,
    at: { x: number; y: number },
    el: HTMLElement | null = null,
  ): void {
    const actions = this.tileActions(tile);
    if (actions.length === 0) return;
    this.pressTimer = window.setTimeout(() => {
      this.suppressTap = true;
      this.markHeld(el);
      haptic('hold');
      this.entityMenu.open({ actions, at });
    }, LONG_PRESS_MS);
  }

  /**
   * Lift the tile whose menu is open above a veiled field (#1638), or let it
   * down with null. Only one tile is ever held: a second menu moves the lift.
   * Class writes, not a binding, because pooled tiles are not Angular's.
   */
  private markHeld(el: HTMLElement | null): void {
    if (this.held === el) return;
    this.held?.classList.remove('is-held');
    el?.classList.add('is-held');
    this.held = el;
    this.holding.set(el !== null);
  }

  private cancelPress(): void {
    clearTimeout(this.pressTimer);
  }

  // -------------------------------------------------------------------------
  // Packing + render
  // -------------------------------------------------------------------------

  private repack(): void {
    // The geometry under a tile brought forward is about to change.
    this.blurFocus();
    const stage = this.stageRef()?.nativeElement;
    const list = this.tiles();
    if (!stage || list.length === 0) {
      this.packing = null;
      return;
    }
    const stageMin = Math.max(1, Math.min(stage.clientWidth, stage.clientHeight));
    if (stageMin <= 1) return;

    const ref = sizingReference(stageMin);
    this.packing = packMosaic(list, (t) => tileSize(t.score, ref) * TILE_BASE);
    this.lensRadius = stageMin;
    this.cx = this.packing.W / 2;
    this.cy = this.packing.W / 2;
    this.stepPx = medianStep(this.packing.tiles, GAP);
    // Its spot names a slot of the old packing.
    this.playing = null;

    this.html.clear();
    this.byId.clear();
    for (const p of this.packing.tiles) {
      this.html.set(`h:${p.id}`, this.tileHtml(p, p.tile));
      this.byId.set(p.id, p);
    }
    // Slot ids changed, so every cell's slot mapping is stale with them.
    this.cells.clear();
    this.cellStamp.clear();
    this.discovered.set([]);
    // Every pooled element now holds markup for a stale packing.
    this.markHeld(null);
    this.dropAllReveals();
    for (const rec of this.live.values()) rec.el.remove();
    this.live.clear();
    this.pool.length = 0;
    this.resumeWalk();
    this.wake();
  }

  /**
   * A fresh packing (a return to home, a resize) picks the walk up from the
   * player rather than waiting for a tap: what is playing takes the centre tile.
   */
  private resumeWalk(): void {
    const track = this.player.currentTrack();
    const packing = this.packing;
    const spot = track && packing && nearestSpot(packing.tiles, packing.W, this.cx, this.cy);
    if (!track || !spot) return;
    const tile = this.trackTile(track);
    this.playing = {
      spot,
      trackId: track.id,
      tile,
      key: tile.key,
      html: '',
      visited: new Set([spotKey(spot)]),
    };
    this.anchor = { x: spot.x, y: spot.y, trackId: track.id };
  }

  private tileHtml(p: PackedTile, t: MosaicTile): string {
    const s = p.size;
    // Type and padding scale with the face: packed small under the fisheye,
    // fixed 12px padding and 13px titles clipped every small tile's label.
    // Title and subtitle carry their natural size; styles.css clamps each to
    // its limits divided by the zoom, so the type holds its size while the
    // field zooms and no face is re-rendered (#2020).
    const faceVars = `--face-pad:${clampPx(s * 0.08, 5, 12)}px;--face-title:${(s * 0.12).toFixed(2)}px;--face-sub:${(s * 0.085).toFixed(2)}px;--face-more:${clampPx(s * 0.24, 20, 32)}px`;
    const title = escapeHtml(this.label(t));
    const subtitle = escapeHtml(t.subtitle);

    if (t.kind === 'vibe' || t.kind === 'downloads') {
      return `<div class="mosaic-face bg-gradient-to-br ${t.gradient} text-white" style="${faceVars}">
        <span style="font-size:${Math.round(s * 0.22)}px" aria-hidden="true">${t.emoji ?? ''}</span>
        <div><b class="mosaic-name" data-overflow-reveal>${title}</b><span class="mosaic-name" data-overflow-reveal>${subtitle}</span></div>
      </div>`;
    }

    if (t.kind === 'genre') {
      return `<div class="mosaic-face bg-theme-surface-2 text-theme-secondary" style="${faceVars}">
        <span class="mosaic-dot"></span>
        <div><b class="mosaic-name" data-overflow-reveal>${title}</b><span class="mosaic-name" data-overflow-reveal>${subtitle}</span></div>
        ${MORE_BUTTON}
      </div>`;
    }

    // Song, resume and playlist faces: cover behind a bottom scrim. The
    // placeholder gradient sits underneath, so a missing or slow cover still
    // reads as a deliberate tile rather than a hole.
    // Sized for the centre, where the fisheye draws it largest.
    const image = this.faceBackground(t, s * CENTER_SCALE);
    const bg = image.startsWith('url(')
      ? `background-image:${image};background-size:cover;background-position:center`
      : `background-image:${image}`;
    return `<div class="mosaic-face text-white" style="${faceVars};${bg}">
      <div class="mosaic-scrim"><b class="mosaic-name" data-overflow-reveal>${title}</b><span class="mosaic-name" data-overflow-reveal>${subtitle}</span></div>
      ${MORE_BUTTON}
    </div>`;
  }

  /** A cover face's `background-image`: the cover at the live rev (#1666) over its placeholder. */
  private faceBackground(t: MosaicTile, sizePx: number): string {
    const fallback = placeholderGradient(t.subtitle, t.title);
    const rel = this.coverRevisions.url(
      t.action.type === 'artist' ? artistCover({ ...t, id: t.action.artistId }) : songCover(t),
      coverSizeBucket(sizePx),
      this.auth.mediaToken(),
    );
    return rel ? `url('${encodeURI(this.server.apiUrl(rel))}'),${fallback}` : fallback;
  }

  /**
   * What a slot shows in a given cell. Home shows the packed tile; any other
   * cell shows its own batch (fetched on first sighting), a pulsing
   * placeholder while it loads, or `null` when the batch ran out of songs for
   * this slot — the renderer simply skips those.
   */
  private contentFor(p: PackedTile, cell: string): TileContent | null {
    const face = this.playingFaceAt(p, cell);
    if (face && this.playing) {
      this.playing.html ||= this.tileHtml(p, face);
      return { key: this.playing.key, html: this.playing.html, kind: face.kind };
    }
    if (cell !== HOME_CELL) {
      const state = this.cells.get(cell) ?? this.enterCell(cell);
      if (state === 'loading') return { key: 'loading', html: LOADING_FACE_HTML, kind: 'loading' };
      if (state instanceof Map) {
        const tile = state.get(p.id);
        if (!tile) return null;
        const key = `${cell}:${p.id}`;
        let html = this.html.get(key);
        if (html === undefined) {
          html = this.tileHtml(p, tile);
          this.html.set(key, html);
        }
        return { key, html, kind: tile.kind };
      }
      // 'base' falls through to the home copy.
    }
    return { key: `h:${p.id}`, html: this.html.get(`h:${p.id}`) ?? '', kind: p.tile.kind };
  }

  /** First sighting of a cell: reserve it, evict stale ones, start its fetch. */
  private enterCell(cell: string): CellState {
    // Offline there is nothing to discover. Show the downloaded set everywhere
    // rather than firing one request per sighted cell that can only fail.
    if (this.setup.isOffline()) {
      this.cells.set(cell, 'base');
      return 'base';
    }
    this.cells.set(cell, 'loading');
    this.evictStaleCells();
    void this.loadCell(cell);
    return 'loading';
  }

  /**
   * Drop the oldest cells nobody has looked at recently, and their cached
   * markup with them. An evicted cell refetches on its next sighting — new
   * content, which for a random batch is no loss at all.
   */
  private evictStaleCells(): void {
    if (this.cells.size <= MAX_CACHED_CELLS) return;
    for (const key of this.cells.keys()) {
      if ((this.cellStamp.get(key) ?? 0) >= this.stamp - CELL_STALE_FRAMES) continue;
      this.cells.delete(key);
      this.cellStamp.delete(key);
      for (const k of this.html.keys()) if (k.startsWith(`${key}:`)) this.html.delete(k);
      if (this.cells.size <= MAX_CACHED_CELLS) return;
    }
  }

  private acquire(key: string, p: PackedTile): PoolRecord {
    let el = this.pool.pop();
    if (!el) {
      el = document.createElement('div');
      el.className = 'mosaic-tile';
      this.stageRef()?.nativeElement.appendChild(el);
    }
    const box = p.size + 2 * TILE_INSET;
    el.style.width = `${box}px`;
    el.style.height = `${box}px`;
    el.style.display = '';
    el.dataset['tileId'] = String(p.id);
    el.setAttribute('data-testid', 'mosaic-tile');
    // A pooled element keeps the level of the tile it last was.
    el.dataset['text'] = 'full';
    const rec: PoolRecord = {
      el,
      transform: '',
      opacity: '',
      text: 'full',
      stamp: 0,
      content: '',
      playing: false,
    };
    this.live.set(key, rec);
    return rec;
  }

  private pop(el: HTMLElement): void {
    if (this.reducedMotion) return;
    const face = el.firstElementChild as HTMLElement | null;
    if (!face) return;
    face.style.animationDelay = `${(Math.random() * 150) | 0}ms`;
    face.classList.add('mosaic-pop');
  }

  /**
   * Ask for one frame. The loop draws only while something moves — a drag, or
   * the coast after one — and otherwise sleeps: a resting mosaic used to redo
   * the whole lens every frame (60–120 a second) to write nothing. Everything
   * that changes what a frame would draw (input, a repack, a cell's batch
   * landing, the stage coming back on screen) calls this.
   */
  private wake(): void {
    if (this.running && this.raf === 0) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (): void => {
    this.raf = 0;
    if (!this.running) return;

    const stage = this.stageRef()?.nativeElement;
    const packing = this.packing;
    if (!stage || !packing) return;

    if (this.glide) {
      const g = this.glide;
      const t = Math.min(1, Math.max(0, (this.now() - g.t0) / g.ms));
      const e = easeOutCubic(t);
      this.cx = g.x0 + (g.x1 - g.x0) * e;
      this.cy = g.y0 + (g.y1 - g.y0) * e;
      if (t >= 1) this.glide = null;
    } else if (!this.dragging) {
      this.cx += this.vx;
      this.cy += this.vy;
      // Friction with a hard snap to zero — the mosaic comes to an actual
      // stop instead of creeping sub-pixel forever (there is deliberately no
      // idle drift; a resting mosaic is at rest).
      ({ vx: this.vx, vy: this.vy } = decayVelocity(this.vx, this.vy));
    }

    const view = { w: stage.clientWidth, h: stage.clientHeight };
    const placements = visiblePlacements(
      packing.tiles,
      { x: this.cx, y: this.cy },
      view,
      packing.W,
      this.lensRadius,
      this.zoom,
    );

    this.stamp++;
    const playingKey = this.playing ? spotKey(this.playing.spot) : null;
    for (const pl of placements) {
      const cell = `${pl.i},${pl.j}`;
      if (cell !== HOME_CELL) this.cellStamp.set(cell, this.stamp);
      const content = this.contentFor(pl.packed, cell);
      if (content === null) continue; // unassigned discovery slot — leave empty

      let rec = this.live.get(pl.key);
      if (!rec) rec = this.acquire(pl.key, pl.packed);
      rec.stamp = this.stamp;
      if (rec.content !== content.key) {
        this.dropReveals(rec.el);
        rec.el.innerHTML = content.html;
        rec.el.dataset['cell'] = cell;
        rec.el.dataset['tileKind'] = content.kind;
        rec.content = content.key;
        this.pop(rec.el);
      }
      // The box is wider than the face by the inset, so it starts that much
      // earlier; scaling about its centre keeps the face where the lens put it.
      const transform = `translate(${(pl.left - TILE_INSET).toFixed(1)}px,${(pl.top - TILE_INSET).toFixed(1)}px) scale(${pl.scale.toFixed(3)})`;
      if (transform !== rec.transform) {
        rec.el.style.transform = transform;
        rec.transform = transform;
      }
      const text = textLevel(pl.packed.size, this.zoom);
      if (text !== rec.text) {
        rec.el.dataset['text'] = text;
        rec.text = text;
      }
      const opacity = pl.opacity.toFixed(2);
      if (opacity !== rec.opacity) {
        rec.el.style.opacity = opacity;
        rec.opacity = opacity;
      }
      const playing = pl.key === playingKey;
      if (playing !== rec.playing) {
        rec.el.classList.toggle('is-playing', playing);
        rec.playing = playing;
      }
    }
    this.placeChip(placements, view);

    // Anything not touched this frame has left the lens — park it for reuse.
    for (const [key, rec] of this.live) {
      if (rec.stamp !== this.stamp) {
        if (rec.el === this.held) this.markHeld(null);
        rec.el.classList.remove('is-playing');
        rec.el.style.display = 'none';
        this.pool.push(rec.el);
        this.live.delete(key);
      }
    }

    if (this.dragging || this.glide || this.vx !== 0 || this.vy !== 0) this.wake();
    else {
      this.setMoving(false);
      this.attachReveals();
    }
  };

  /**
   * The "Now playing" chip: shown while the playing tile is off screen, pinned
   * to the stage's edge in the direction of it. Element writes, like the rest
   * of the loop's.
   */
  private placeChip(placements: readonly Placement[], view: { w: number; h: number }): void {
    const chip = this.chipRef()?.nativeElement;
    if (!chip) return;
    const p = this.playing;
    const show = p !== null && !spotOnScreen(placements, p.spot);
    if (show !== this.chipShown) {
      chip.hidden = !show;
      this.chipShown = show;
    }
    if (!p || !show) return;
    const title = this.player.currentTrack()?.title ?? '';
    if (title !== this.chipTitle) {
      chip.setAttribute('aria-label', this.i18n.t('mosaic.nowPlayingLabel', { title }));
      this.chipTitle = title;
    }
    const a = Math.atan2(p.spot.y - this.cy, p.spot.x - this.cx);
    const rx = Math.max(0, view.w / 2 - CHIP_EDGE_X);
    const ry = Math.max(0, view.h / 2 - CHIP_EDGE_Y);
    chip.style.left = `${(view.w / 2 + Math.cos(a) * rx).toFixed(1)}px`;
    chip.style.top = `${(view.h / 2 + Math.sin(a) * ry).toFixed(1)}px`;
    chip.style.setProperty('--chip-angle', `${a.toFixed(3)}rad`);
  }

  /**
   * Give every face on screen its name reveals (#1707), once the field is at
   * rest. Never mid-pan: a reveal reads layout as it starts, and between the
   * loop's writes that would force one layout per tile entering the lens. A
   * touch pass waits for the field to be still anyway.
   */
  private attachReveals(): void {
    for (const { el } of this.live.values()) {
      if (!this.reveals.has(el))
        this.reveals.set(el, attachOverflowReveals(el, this.revealEnv, el));
    }
  }

  /** A pooled element's face is about to be replaced: its reveals go with it. */
  private dropReveals(el: HTMLElement): void {
    for (const r of this.reveals.get(el) ?? []) r.destroy();
    this.reveals.delete(el);
  }

  private dropAllReveals(): void {
    for (const el of [...this.reveals.keys()]) this.dropReveals(el);
  }

  /**
   * The rim blur stands down while the field moves and comes back at rest
   * (#1638): measured on a weak GPU, a `backdrop-filter` re-blurring the whole
   * field every frame of a pan quadrupled the dropped frames, and with it off
   * mid-pan the pan cost the same as before the blur existed. Set on the move
   * that crosses the tap slop, so a tap or a still hold never flickers it;
   * cleared by the frame that finds the field at rest. A class write, not a
   * signal, like every other write the loop makes.
   */
  private setMoving(moving: boolean): void {
    if (this.moving === moving) return;
    this.moving = moving;
    this.stageRef()?.nativeElement.classList.toggle('is-moving', moving);
  }
}
