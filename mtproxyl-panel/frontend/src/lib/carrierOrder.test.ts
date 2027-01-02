import {
  canMoveMtddCarrier,
  canToggleMtddCarrier,
  isValidMtddCarriers,
  moveMtddCarrier,
  mtddAvailableCarriers,
  mtddCarrierLockReason,
  parseMtddCarriers,
  toggleMtddCarrier,
  type MtddCarrier,
} from './carrierOrder';

function assertDeepEqual(actual: unknown, expected: unknown, label?: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label ? label + ': ' : ''}expected ${e}, got ${a}`);
  }
}

// Все 64 непустых перестановки {http3, websocket, https, webrtc} против правил mtdd 1.1.1 src/config.cpp.
function expectedValid(p: readonly MtddCarrier[]): boolean {
  const firstTcp = p.find((c) => c === 'websocket' || c === 'https');
  if (!firstTcp) return false;
  if (p.includes('webrtc') && firstTcp !== 'websocket') return false;
  return true;
}

const all: MtddCarrier[] = ['http3', 'websocket', 'https', 'webrtc'];
const perms: MtddCarrier[][] = [];
function gen(cur: MtddCarrier[]) {
  if (cur.length > 0) perms.push([...cur]);
  if (cur.length === all.length) return;
  for (const item of all) {
    if (!cur.includes(item)) {
      cur.push(item);
      gen(cur);
      cur.pop();
    }
  }
}
gen([]);
assertDeepEqual(perms.length, 64, 'permutation count');
for (const p of perms) {
  assertDeepEqual(isValidMtddCarriers(p), expectedValid(p), `valid(${p.join(',')})`);
}
assertDeepEqual(isValidMtddCarriers([]), false, 'empty invalid');
assertDeepEqual(isValidMtddCarriers(['websocket', 'websocket']), false, 'duplicate invalid');
assertDeepEqual(isValidMtddCarriers(['http3']), false, 'http3-only invalid');
assertDeepEqual(isValidMtddCarriers(['http3', 'webrtc']), false, 'http3+webrtc without tcp invalid');

assertDeepEqual(parseMtddCarriers(''), ['websocket', 'https']);
assertDeepEqual(parseMtddCarriers('https,websocket'), ['https', 'websocket']);
assertDeepEqual(parseMtddCarriers('http3,websocket,https'), ['http3', 'websocket', 'https']);
assertDeepEqual(parseMtddCarriers('http3,websocket,https,webrtc'), ['http3', 'websocket', 'https', 'webrtc']);
assertDeepEqual(parseMtddCarriers('http3,https,websocket,webrtc'), ['http3', 'websocket', 'https', 'webrtc']);
assertDeepEqual(parseMtddCarriers('http3'), ['websocket', 'http3']);
assertDeepEqual(parseMtddCarriers('websocket-lanes,https'), ['https']);

// Включение http3 ставит его запасным сразу после основного TCP-транспорта, затем стрелка ↑ делает первым.
assertDeepEqual(toggleMtddCarrier(['websocket', 'https'], 'http3'), ['websocket', 'http3', 'https']);
assertDeepEqual(moveMtddCarrier(['websocket', 'http3', 'https'], 1, -1), ['http3', 'websocket', 'https']);
assertDeepEqual(moveMtddCarrier(['websocket', 'http3', 'https'], 1, 1), ['websocket', 'https', 'http3']);
assertDeepEqual(toggleMtddCarrier(['https'], 'http3'), ['https', 'http3']);
assertDeepEqual(toggleMtddCarrier(['http3', 'websocket', 'https'], 'http3'), ['websocket', 'https']);

// Включение webrtc из https-only или http3,https ставит websocket перед https, сохраняя http3.
assertDeepEqual(toggleMtddCarrier(['https'], 'webrtc'), ['websocket', 'https', 'webrtc']);
assertDeepEqual(toggleMtddCarrier(['http3', 'https'], 'webrtc'), ['http3', 'websocket', 'https', 'webrtc']);
assertDeepEqual(toggleMtddCarrier(['https', 'websocket'], 'webrtc'), ['websocket', 'https', 'webrtc']);
assertDeepEqual(toggleMtddCarrier(['http3', 'websocket'], 'webrtc'), ['http3', 'websocket', 'webrtc']);

// Нельзя выключить последний TCP-транспорт и нельзя выключить websocket при активном webrtc.
assertDeepEqual(canToggleMtddCarrier(['websocket'], 'websocket'), false);
assertDeepEqual(canToggleMtddCarrier(['http3', 'websocket'], 'websocket'), false);
assertDeepEqual(canToggleMtddCarrier(['http3', 'https'], 'https'), false);
assertDeepEqual(canToggleMtddCarrier(['http3', 'websocket', 'https'], 'websocket'), true);
assertDeepEqual(canToggleMtddCarrier(['http3', 'websocket', 'https', 'webrtc'], 'websocket'), false);
assertDeepEqual(
  mtddCarrierLockReason(['http3', 'websocket'], 'websocket'),
  'Нужен хотя бы один TCP-транспорт (websocket или https)',
);
assertDeepEqual(mtddCarrierLockReason(['websocket'], 'websocket'), 'Должен остаться хотя бы один транспорт');
assertDeepEqual(mtddCarrierLockReason(['websocket', 'https', 'webrtc'], 'websocket'), 'WebSocket нужен, пока включён WebRTC');
assertDeepEqual(mtddCarrierLockReason(['http3', 'websocket', 'https'], 'http3'), null);

// Стрелки с http3 и webrtc.
assertDeepEqual(canMoveMtddCarrier(['websocket', 'https', 'webrtc'], 1, -1), false);
assertDeepEqual(moveMtddCarrier(['websocket', 'https', 'webrtc'], 2, -1), ['websocket', 'webrtc', 'https']);
assertDeepEqual(moveMtddCarrier(['websocket', 'webrtc', 'https'], 1, -1), ['webrtc', 'websocket', 'https']);
assertDeepEqual(moveMtddCarrier(['webrtc', 'websocket', 'http3', 'https'], 2, -1), ['webrtc', 'http3', 'websocket', 'https']);
assertDeepEqual(moveMtddCarrier(['webrtc', 'http3', 'websocket', 'https'], 1, -1), ['http3', 'webrtc', 'websocket', 'https']);

assertDeepEqual(mtddAvailableCarriers(['websocket', 'https'], false, false), ['websocket', 'https']);
assertDeepEqual(mtddAvailableCarriers(['websocket', 'https'], false, true), ['http3', 'websocket', 'https']);
assertDeepEqual(mtddAvailableCarriers(['websocket', 'https'], true, false), ['websocket', 'https', 'webrtc']);
assertDeepEqual(mtddAvailableCarriers(['websocket', 'https'], true, true), ['http3', 'websocket', 'https', 'webrtc']);
assertDeepEqual(mtddAvailableCarriers(['http3', 'websocket'], false, false), ['http3', 'websocket', 'https']);

console.log('carrierOrder tests OK');
