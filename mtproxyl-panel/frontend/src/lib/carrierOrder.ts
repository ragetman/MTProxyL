export const MTDD_CARRIERS = ['http3', 'websocket', 'https', 'webrtc'] as const;
export type MtddCarrier = (typeof MTDD_CARRIERS)[number];

const isMtddCarrier = (value: string): value is MtddCarrier =>
  value === 'http3' || value === 'websocket' || value === 'https' || value === 'webrtc';

function firstTcpCarrier(order: readonly string[]): 'websocket' | 'https' | null {
  for (const item of order) {
    if (item === 'websocket' || item === 'https') return item;
  }
  return null;
}

/** Повторяет правила _mtdd_carriers_valid из lib/mtdd_web.sh и mtdd 1.1.1 src/config.cpp. */
export function isValidMtddCarriers(order: readonly string[]): boolean {
  if (order.length === 0 || order.length > MTDD_CARRIERS.length) return false;
  const seen = new Set<string>();
  for (const item of order) {
    if (!isMtddCarrier(item) || seen.has(item)) return false;
    seen.add(item);
  }
  const tcp = firstTcpCarrier(order);
  if (!tcp) return false;
  if (seen.has('webrtc')) return tcp === 'websocket';
  return true;
}

export function parseMtddCarriers(value: string): MtddCarrier[] {
  const seen = new Set<MtddCarrier>();
  const parsed: MtddCarrier[] = [];
  for (const raw of value.split(',')) {
    const item = raw.trim();
    if (isMtddCarrier(item) && !seen.has(item)) {
      seen.add(item);
      parsed.push(item);
    }
  }
  if (parsed.length === 0) return ['websocket', 'https'];
  if (isValidMtddCarriers(parsed)) return parsed;
  if (!firstTcpCarrier(parsed)) return ['websocket', ...parsed];
  // При невалидном порядке с webrtc ставим websocket перед https, сохраняя http3.
  const withoutWs = parsed.filter((c) => c !== 'websocket');
  const httpsIdx = withoutWs.indexOf('https');
  if (httpsIdx >= 0) {
    return [...withoutWs.slice(0, httpsIdx), 'websocket', ...withoutWs.slice(httpsIdx)];
  }
  return ['websocket', ...withoutWs];
}

export function mtddAvailableCarriers(
  order: readonly MtddCarrier[],
  webrtcSupported: boolean,
  http3Supported = false,
): MtddCarrier[] {
  const result: MtddCarrier[] = [];
  if (http3Supported || order.includes('http3')) result.push('http3');
  result.push('websocket', 'https');
  if (webrtcSupported || order.includes('webrtc')) result.push('webrtc');
  return result;
}

export function toggleMtddCarrier(order: readonly MtddCarrier[], carrier: MtddCarrier): MtddCarrier[] | null {
  if (order.includes(carrier)) {
    const next = order.filter((c) => c !== carrier);
    return isValidMtddCarriers(next) ? next : null;
  }
  if (carrier === 'http3') {
    const tcp = firstTcpCarrier(order);
    const idx = tcp ? order.indexOf(tcp) : -1;
    if (idx >= 0) {
      return [...order.slice(0, idx + 1), 'http3', ...order.slice(idx + 1)];
    }
    return ['websocket', 'http3', ...order];
  }
  if (carrier === 'webrtc') {
    if (firstTcpCarrier(order) === 'websocket') return [...order, 'webrtc'];
    const withoutWs = order.filter((c) => c !== 'websocket');
    const httpsIdx = withoutWs.indexOf('https');
    if (httpsIdx >= 0) {
      return [...withoutWs.slice(0, httpsIdx), 'websocket', ...withoutWs.slice(httpsIdx), 'webrtc'];
    }
    return ['websocket', ...withoutWs, 'webrtc'];
  }
  const next = [...order, carrier];
  return isValidMtddCarriers(next) ? next : null;
}

export function canToggleMtddCarrier(order: readonly MtddCarrier[], carrier: MtddCarrier): boolean {
  return toggleMtddCarrier(order, carrier) !== null;
}

export function moveMtddCarrier(order: readonly MtddCarrier[], index: number, delta: -1 | 1): MtddCarrier[] | null {
  const target = index + delta;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) return null;
  const next = [...order];
  [next[index], next[target]] = [next[target], next[index]];
  return isValidMtddCarriers(next) ? next : null;
}

export function canMoveMtddCarrier(order: readonly MtddCarrier[], index: number, delta: -1 | 1): boolean {
  return moveMtddCarrier(order, index, delta) !== null;
}

export function mtddCarrierLockReason(order: readonly MtddCarrier[], carrier: MtddCarrier): string | null {
  if (!order.includes(carrier)) return null;
  if (order.length <= 1) return 'Должен остаться хотя бы один транспорт';
  if (carrier === 'websocket' && order.includes('webrtc')) return 'WebSocket нужен, пока включён WebRTC';
  if ((carrier === 'websocket' || carrier === 'https') && !firstTcpCarrier(order.filter((c) => c !== carrier))) {
    return 'Нужен хотя бы один TCP-транспорт (websocket или https)';
  }
  return null;
}
