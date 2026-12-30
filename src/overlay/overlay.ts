import { CatStickerEngine } from '../cat/CatStickerEngine';
import { CatSettings, DEFAULT_SETTINGS, PointerEventPayload } from '../types';

export type DemoActionType = 'walk' | 'click' | 'scroll' | 'dizzy' | 'sleep' | 'meow' | 'skid';

export interface OverlaySnapshotPayload {
  snapshot: import('../types').CatOverlaySnapshot;
  playAudio: boolean;
  renderVisual: boolean;
}

declare global {
  interface Window {
    catCursorAPI?: {
      getSettings: () => Promise<CatSettings>;
      updateSettings: (partial: Partial<CatSettings>) => Promise<CatSettings>;
      onSettingsChanged: (cb: (settings: CatSettings) => void) => () => void;
      onPointerEvent: (cb: (ev: PointerEventPayload) => void) => () => void;
      openSettings: () => void;
      triggerDemoAction: (action: DemoActionType) => void;
      onDemoAction: (cb: (action: DemoActionType) => void) => () => void;
      onOverlaySnapshot?: (cb: (payload: OverlaySnapshotPayload) => void) => () => void;
      onOverlayClear?: (cb: () => void) => () => void;
      getHomeState?: () => Promise<boolean>;
      toggleParkInHome?: () => void;
      resetHomePosition?: () => void;
      onHomeStateChanged?: (cb: (inHome: boolean) => void) => () => void;
      quitApp: () => void;
    };
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('cat-canvas') as HTMLCanvasElement;
  const api = window.catCursorAPI;

  const initialSettings = api ? await api.getSettings() : { ...DEFAULT_SETTINGS };
  const engine = new CatStickerEngine({
    canvas,
    previewMode: false,
    initialSettings
  });

  const handleResize = () => {
    engine.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', handleResize);

  if (api) {
    api.onSettingsChanged((next) => {
      engine.applySettings(next);
    });

    if (api.onOverlaySnapshot && api.onOverlayClear) {
      engine.setExternalControl(true);
      api.onOverlaySnapshot((payload) => {
        engine.applyExternalSnapshot(payload);
      });
      api.onOverlayClear(() => {
        engine.clearExternalFrame();
      });
    } else {
      api.onPointerEvent((ev) => {
        if (ev.type === 'move' && typeof ev.x === 'number' && typeof ev.y === 'number') {
          engine.onPointerMove(ev.x, ev.y);
        } else if (ev.type === 'down') {
          engine.onMouseDown(0);
        } else if (ev.type === 'rdown') {
          engine.onMouseDown(2);
        } else if (ev.type === 'up') {
          engine.onMouseUp();
        } else if (ev.type === 'wheel') {
          engine.onWheel(ev.delta ?? 120);
        }
      });

      api.onDemoAction((action) => {
        if (action === 'walk') engine.triggerWalkDemo();
        else if (action === 'click') engine.triggerClickDemo();
        else if (action === 'scroll') engine.triggerScrollDemo();
        else if (action === 'dizzy') engine.triggerDizzy();
        else if (action === 'sleep') engine.triggerSleepDemo();
        else if (action === 'meow') engine.triggerMeowDemo();
        else if (action === 'skid') engine.triggerSkid();
      });
    }
  } else {
    window.addEventListener('pointermove', (e) => {
      engine.onPointerMove(e.clientX, e.clientY);
    });
    window.addEventListener('pointerdown', (e) => {
      engine.onMouseDown(e.button);
    });
    window.addEventListener('pointerup', () => {
      engine.onMouseUp();
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener(
      'wheel',
      (e) => {
        engine.onWheel(e.deltaY);
      },
      { passive: true }
    );
  }

  engine.start();
}

bootstrap();
