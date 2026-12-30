import { CatHomeStyle } from '../types';

export interface HomeStyleMeta {
  id: CatHomeStyle;
  nameTh: string;
  bedDx: number;
  bedDy: number;
  drawSize: number;
  dropRx: number;
  dropRy: number;
  topBadgeY: number;
}

export const DESKTOP_HOME_SCALE = 1.08;

export const CAT_HOME_LIST: HomeStyleMeta[] = [
  { id: 'condo', nameTh: 'คอนโด', bedDx: 0, bedDy: -75, drawSize: 66, dropRx: 50, dropRy: 28, topBadgeY: -130 },
  { id: 'cushion', nameTh: 'เบาะ', bedDx: 0, bedDy: -22, drawSize: 70, dropRx: 52, dropRy: 24, topBadgeY: -76 },
  { id: 'basket', nameTh: 'ตะกร้า', bedDx: 0, bedDy: -25, drawSize: 66, dropRx: 50, dropRy: 24, topBadgeY: -78 },
  { id: 'box', nameTh: 'กล่องลัง', bedDx: 0, bedDy: -33, drawSize: 68, dropRx: 50, dropRy: 25, topBadgeY: -86 },
  { id: 'bed', nameTh: 'เตียงนอน', bedDx: -4, bedDy: -24, drawSize: 68, dropRx: 54, dropRy: 26, topBadgeY: -88 }
];

export function getHomeMeta(style: CatHomeStyle): HomeStyleMeta {
  return CAT_HOME_LIST.find((h) => h.id === style) ?? CAT_HOME_LIST[0];
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export interface HomeRenderState {
  style: CatHomeStyle;
  cx: number;
  cy: number;
  scale?: number;
  bounce?: number;
  toyAngle?: number;
  showDropTarget?: boolean;
  dropReady?: boolean;
  hoverAny?: boolean;
  hoverMoveHandle?: boolean;
  draggingHome?: boolean;
  inHome?: boolean;
  viewportW?: number;
}

export function drawHomeBack(ctx: CanvasRenderingContext2D, st: HomeRenderState): void {
  const s = st.scale ?? DESKTOP_HOME_SCALE;
  const bounce = st.bounce ?? 0;
  const sqY = bounce > 0 ? Math.sin(bounce * Math.PI) * 0.06 : 0;
  const m = getHomeMeta(st.style);

  ctx.save();
  ctx.translate(st.cx, st.cy);
  ctx.scale(s * (1 + sqY * 0.7), s * (1 - sqY));

  // Soft desk contact shadow
  const grad = ctx.createRadialGradient(0, -2, 6, 0, -2, 55);
  grad.addColorStop(0, 'rgba(18, 22, 32, 0.24)');
  grad.addColorStop(1, 'rgba(18, 22, 32, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, -1, 55, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (st.style === 'condo') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeRect(-44, -40, 88, 38);
    ctx.strokeRect(-47, -43, 94, 9);
    ctx.strokeRect(-9, -73, 18, 32);
    ctx.strokeRect(-44, -75, 88, 9);
    ctx.beginPath();
    ctx.moveTo(-42, -73);
    ctx.bezierCurveTo(-42, -104, -26, -110, -15, -96);
    ctx.lineTo(15, -96);
    ctx.bezierCurveTo(26, -110, 42, -104, 42, -73);
    ctx.closePath();
    ctx.stroke();

    // Lower cubby
    ctx.fillStyle = '#f6e7cf';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    rr(ctx, -44, -40, 88, 38, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#edd2ac';
    rr(ctx, -47, -43, 94, 9, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a37b56';
    ctx.beginPath();
    ctx.moveTo(-13, -3);
    ctx.lineTo(-13, -21);
    ctx.arc(0, -21, 13, Math.PI, 0);
    ctx.lineTo(13, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5bd41';
    rr(ctx, -10, -8, 20, 5, 2.5);
    ctx.fill();

    // Sisal pillar
    ctx.fillStyle = '#e5be82';
    rr(ctx, -9, -73, 18, 31, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 82, 34, 0.45)';
    ctx.lineWidth = 1.4;
    for (let ry = -68; ry <= -47; ry += 5.5) {
      ctx.beginPath();
      ctx.moveTo(-8, ry);
      ctx.lineTo(8, ry - 2);
      ctx.stroke();
    }

    // Hanging pom-pom toy
    ctx.save();
    ctx.translate(29, -67);
    ctx.rotate(st.toyAngle ?? 0);
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath();
    ctx.arc(0, 17, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Upper wooden tray + cat-ear backrest cushion
    ctx.fillStyle = '#edd2ac';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    rr(ctx, -44, -75, 88, 9, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.moveTo(-42, -73);
    ctx.quadraticCurveTo(-41, -98, -28, -104);
    ctx.quadraticCurveTo(-19, -108, -14, -96);
    ctx.quadraticCurveTo(0, -98, 14, -96);
    ctx.quadraticCurveTo(19, -108, 28, -104);
    ctx.quadraticCurveTo(41, -98, 42, -73);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.ellipse(0, -76, 36, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (st.style === 'cushion') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.ellipse(0, -18, 48, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-26, -33, 14, Math.PI * 0.9, Math.PI * 2.1);
    ctx.arc(26, -33, 14, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();

    ctx.fillStyle = '#f29e86';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-26, -32, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(26, -32, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbd4c6';
    ctx.beginPath();
    ctx.arc(-26, -32, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(26, -32, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f29e86';
    ctx.beginPath();
    ctx.ellipse(0, -17, 48, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5e4';
    ctx.beginPath();
    ctx.ellipse(0, -19, 36, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (st.style === 'basket') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.ellipse(0, -24, 48, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
    rr(ctx, -42, -26, 84, 24, 12);
    ctx.stroke();

    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-45, -24, 6, Math.PI * 0.4, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(45, -24, 6, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.stroke();

    ctx.fillStyle = '#c88d52';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -26, 45, 20, 0, Math.PI, 0);
    ctx.lineTo(43, -10);
    ctx.lineTo(-43, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.ellipse(0, -22, 37, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (st.style === 'box') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeRect(-42, -34, 84, 32);
    ctx.beginPath();
    ctx.moveTo(-42, -34);
    ctx.lineTo(-50, -44);
    ctx.lineTo(50, -44);
    ctx.lineTo(42, -34);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#cda06b';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-42, -34);
    ctx.lineTo(-51, -24);
    ctx.lineTo(-42, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(42, -34);
    ctx.lineTo(51, -24);
    ctx.lineTo(42, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dfb583';
    ctx.beginPath();
    ctx.moveTo(-42, -34);
    ctx.lineTo(-37, -48);
    ctx.lineTo(37, -48);
    ctx.lineTo(42, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9c6e42';
    ctx.fillRect(-40, -34, 80, 14);
    ctx.fillStyle = '#eef8f1';
    ctx.beginPath();
    ctx.ellipse(0, -24, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (st.style === 'bed') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeRect(-46, -54, 92, 50);

    ctx.fillStyle = '#f3dfc1';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-46, -12);
    ctx.lineTo(-46, -46);
    ctx.quadraticCurveTo(-46, -56, -34, -56);
    ctx.lineTo(-22, -56);
    ctx.quadraticCurveTo(0, -64, 22, -56);
    ctx.lineTo(34, -56);
    ctx.quadraticCurveTo(46, -56, 46, -46);
    ctx.lineTo(46, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, -45, 2.3, 0, Math.PI * 2);
    ctx.arc(-3.5, -48, 1.3, 0, Math.PI * 2);
    ctx.arc(0, -49, 1.3, 0, Math.PI * 2);
    ctx.arc(3.5, -48, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2;
    rr(ctx, -44, -30, 88, 20, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#b4e4cb';
    rr(ctx, -39, -35, 32, 16, 7);
    ctx.fill();
    ctx.stroke();
  }

  if (st.showDropTarget) {
    const ready = Boolean(st.dropReady);
    ctx.save();
    ctx.strokeStyle = ready ? '#10b981' : '#f59e0b';
    ctx.fillStyle = ready ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.13)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(m.bedDx, m.bedDy - 4, m.dropRx, m.dropRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '600 12px system-ui, sans-serif';
    const tip = ready ? `✓ ปล่อยให้นอนใน${m.nameTh}!` : `วางลง${m.nameTh}เลย`;
    const tw = ctx.measureText(tip).width + 14;
    ctx.fillStyle = ready ? '#ecfdf5' : '#fffbeb';
    ctx.strokeStyle = ready ? '#10b981' : '#f59e0b';
    ctx.lineWidth = 1.2;
    rr(ctx, -tw / 2, m.topBadgeY, tw, 21, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ready ? '#047857' : '#b45309';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tip, 0, m.topBadgeY + 10.5);
    ctx.restore();
  }

  ctx.restore();
}

export function drawHomeFront(ctx: CanvasRenderingContext2D, st: HomeRenderState): void {
  const s = st.scale ?? DESKTOP_HOME_SCALE;
  const bounce = st.bounce ?? 0;
  const sqY = bounce > 0 ? Math.sin(bounce * Math.PI) * 0.06 : 0;
  const m = getHomeMeta(st.style);

  ctx.save();
  ctx.translate(st.cx, st.cy);
  ctx.scale(s * (1 + sqY * 0.7), s * (1 - sqY));

  if (st.style === 'condo') {
    ctx.fillStyle = '#f4bc46';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-42, -74);
    ctx.quadraticCurveTo(0, -64, 42, -74);
    ctx.lineTo(42, -67);
    ctx.quadraticCurveTo(0, -56, -42, -67);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 250, 230, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-34, -71);
    ctx.quadraticCurveTo(0, -62.5, 34, -71);
    ctx.stroke();

    ctx.fillStyle = '#fff9ea';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 1.6;
    rr(ctx, -10, -67, 20, 12, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, -60, 2.2, 0, Math.PI * 2);
    ctx.arc(-3.4, -62.8, 1.3, 0, Math.PI * 2);
    ctx.arc(0, -63.8, 1.3, 0, Math.PI * 2);
    ctx.arc(3.4, -62.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (st.style === 'cushion') {
    ctx.fillStyle = '#f29e86';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-47, -19);
    ctx.quadraticCurveTo(0, -6, 47, -19);
    ctx.quadraticCurveTo(49, -1, 0, 1);
    ctx.quadraticCurveTo(-49, -1, -47, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,238,0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-32, -13);
    ctx.quadraticCurveTo(0, -4, 32, -13);
    ctx.stroke();
  } else if (st.style === 'basket') {
    ctx.fillStyle = '#dfb07a';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-44, -22);
    ctx.quadraticCurveTo(0, -11, 44, -22);
    ctx.lineTo(39, -4);
    ctx.quadraticCurveTo(0, 3, -39, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(120, 72, 30, 0.45)';
    ctx.lineWidth = 1.5;
    for (let wx = -30; wx <= 30; wx += 12) {
      ctx.beginPath();
      ctx.moveTo(wx, -15);
      ctx.lineTo(wx + 4, -4);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-38, -10);
    ctx.quadraticCurveTo(0, -2, 38, -10);
    ctx.stroke();

    ctx.fillStyle = '#e8bf8e';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-46, -24);
    ctx.quadraticCurveTo(0, -12, 46, -24);
    ctx.lineTo(45, -18);
    ctx.quadraticCurveTo(0, -7, -45, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (st.style === 'box') {
    ctx.fillStyle = '#e0b583';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2.2;
    rr(ctx, -42, -26, 84, 25, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 246, 220, 0.72)';
    ctx.fillRect(-10, -25, 20, 11);
    ctx.fillStyle = '#d3a46f';
    ctx.beginPath();
    ctx.moveTo(-42, -26);
    ctx.lineTo(42, -26);
    ctx.lineTo(39, -18);
    ctx.lineTo(-39, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7c4e24';
    ctx.beginPath();
    ctx.arc(0, -9.5, 2.2, 0, Math.PI * 2);
    ctx.arc(-3.2, -12.3, 1.3, 0, Math.PI * 2);
    ctx.arc(0, -13.2, 1.3, 0, Math.PI * 2);
    ctx.arc(3.2, -12.3, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (st.style === 'bed') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222530';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -29);
    ctx.quadraticCurveTo(22, -32, 43, -24);
    ctx.lineTo(43, -10);
    ctx.lineTo(-6, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a7dcc0';
    ctx.beginPath();
    ctx.moveTo(-6, -29);
    ctx.quadraticCurveTo(18, -32, 43, -24);
    ctx.lineTo(43, -18);
    ctx.quadraticCurveTo(18, -24, -6, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#edd2ac';
    rr(ctx, -46, -13, 92, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9b88c';
    rr(ctx, -40, -5, 8, 5, 2);
    ctx.fill();
    ctx.stroke();
    rr(ctx, 32, -5, 8, 5, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Move handle pill on bottom-right corner when hovering or dragging
  if (st.hoverAny || st.hoverMoveHandle || st.draggingHome) {
    ctx.save();
    const active = st.draggingHome || st.hoverMoveHandle;
    ctx.fillStyle = active ? '#f59e0b' : 'rgba(255,255,255,0.95)';
    ctx.strokeStyle = active ? '#b45309' : 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(46, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = active ? '#ffffff' : '#374151';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✥', 46, -5.5);
    ctx.restore();
  }

  if (st.hoverAny && !st.draggingHome && !st.showDropTarget) {
    ctx.font = '600 11.5px system-ui, sans-serif';
    const hint = st.inHome
      ? 'คลิกปลุก · ลากออก · ลาก ✥ ย้าย'
      : `ลาก${m.nameTh}ย้ายที่ได้เลย`;
    const tw = ctx.measureText(hint).width + 14;
    const minBx = st.viewportW ? (-st.cx / s + tw / 2 + 8) : -999;
    const maxBx = st.viewportW ? ((st.viewportW - st.cx) / s - tw / 2 - 8) : 999;
    const bx = Math.max(minBx, Math.min(maxBx, 0));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 1;
    rr(ctx, bx - tw / 2, m.topBadgeY, tw, 20, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, bx, m.topBadgeY + 10);
  }

  ctx.restore();
}
