export type CatBreedId =
  | 'black'
  | 'orange'
  | 'calico'
  | 'tuxedo'
  | 'siamese'
  | 'khaomanee'
  | 'blue'
  | 'sakura'
  | 'mine-calico'
  | 'mine-tabby'
  | 'mine-black'
  | 'mine-tortie'
  | 'custom';

export type CursorMode = 'follow' | 'cursor';
export type PointerStyle = 'none' | 'dot' | 'paw';
export type FpsLimit = 60 | 30 | 20;
export type CatHomeStyle = 'condo' | 'cushion' | 'basket' | 'box' | 'bed';

export type CatAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'skid'
  | 'jump'
  | 'held'
  | 'click'
  | 'pounce'
  | 'drag'
  | 'scroll'
  | 'dizzy'
  | 'sleep';

export interface CatPalette {
  body: string;
  secondary: string;
  accent: string;
  innerEar: string;
  nose: string;
  eyeLeft: string;
  eyeRight: string;
  collar: string;
  pattern: 'solid' | 'tabby' | 'calico' | 'tuxedo' | 'siamese' | 'calicoWhite' | 'tortie';
  /** Optional overrides used by personal "my cat" models */
  paw?: string;      // Sock / mitten colour
  bell?: string;     // Collar bell colour
  tailTip?: string;  // Tail tip colour
  chin?: string;     // Chin / bib colour
  extra?: string;    // Third patch colour (e.g. grey tabby head patch)
}

export interface CatBreed {
  id: CatBreedId;
  name: string;
  nameTh: string;
  tagline: string;
  palette: CatPalette;
  group?: 'preset' | 'mine';
  photo?: string;
}

export interface CatSettings {
  breed: CatBreedId;
  customBody: string;
  customAccent: string;
  customEye: string;
  showCollar: boolean;
  size: number;          // 0.6 to 1.8 (1.0 default)
  speed: number;         // 0.5 to 2.0 (1.0 default)
  followDistance: number;// 36 to 300 px
  seamJump: boolean;     // Jump across monitor borders in follow mode
  showHome: boolean;     // Show desktop cat condo/bed from startup
  homeStyle: CatHomeStyle;
  homeX: number | null;  // Saved virtual desktop anchor X (null = primary bottom-right)
  homeY: number | null;  // Saved virtual desktop anchor Y (null = primary bottom-right)
  mode: CursorMode;
  pointerStyle: PointerStyle;
  fpsLimit: FpsLimit;
  ecoSleep: boolean;     // Drop FPS while napping
  sleepAfterSec: number; // 4 to 20 seconds
  soundEnabled: boolean;
  soundVolume: number;   // 0 to 1
  visible: boolean;
  launchAtStartup: boolean;
}

export const DEFAULT_SETTINGS: CatSettings = {
  breed: 'black',
  customBody: '#2b2d36',
  customAccent: '#f4a261',
  customEye: '#f5b82e',
  showCollar: false,
  size: 1.0,
  speed: 1.0,
  followDistance: 52,
  seamJump: true,
  showHome: true,
  homeStyle: 'condo',
  homeX: null,
  homeY: null,
  mode: 'follow',
  pointerStyle: 'dot',
  fpsLimit: 60,
  ecoSleep: true,
  sleepAfterSec: 7,
  soundEnabled: true,
  soundVolume: 0.45,
  visible: true,
  launchAtStartup: false
};

export interface PointerEventPayload {
  type: 'move' | 'down' | 'up' | 'rdown' | 'wheel';
  x?: number;
  y?: number;
  delta?: number;
}

export interface CatOverlayFxEvent {
  kind: 'click' | 'heart' | 'dust' | 'zzz';
  x: number;
  y: number;
  facing: number;
}

export interface CatOverlaySnapshot {
  catX: number;
  catY: number;
  pointerX: number;
  pointerY: number;
  facing: number;
  swatSide: number;
  animState: CatAnimState;
  walkCycle: number;
  elapsed: number;
  blinkOpen: boolean;
  clickTimer: number;
  pounceTimer: number;
  jumpProgress?: number;
  jumpArcHeight?: number;
  landSquashTimer?: number;
  inHome?: boolean;
  showHome?: boolean;
  homeStyle?: CatHomeStyle;
  homeX?: number;
  homeY?: number;
  dragMode?: 'cat' | 'home' | null;
  dragMoved?: boolean;
  dragTilt?: number;
  dropReady?: boolean;
  hoverCat?: boolean;
  hoverHome?: boolean;
  hoverMoveHandle?: boolean;
  hoverKind?: 'none' | 'grab' | 'move' | 'grabbing';
  homeBounce?: number;
  toyAngle?: number;
  landBounce?: number;
  scrollAngle: number;
  dizzyTimer: number;
  meowBubbleTimer: number;
  sleepBlend: number;
  soundEvent?: 'boop' | 'meow' | 'trill' | 'dizzy' | null;
  purrActive: boolean;
  fxEvents?: CatOverlayFxEvent[];
}

