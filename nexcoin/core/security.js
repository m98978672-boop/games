// NexCoin Core — безопасность: HMAC, nonce, device fingerprint, VPN-детект
const crypto = require('crypto');

function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function hmac(secret, data) { return crypto.createHmac('sha256', secret).update(String(data)).digest('hex'); }
function timingSafeEqual(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// Сетевой отпечаток: максимум по сети, без паролей/лица/отпечатков
// IP + ASN + HWID + ник + JA3 + версия + XUID (Bedrock)
function deviceFingerprint(payload) {
  const parts = [
    payload.hwid || '',
    payload.mac || '',
    payload.disk || '',
    payload.motherboard || '',
    payload.cpu || '',
    payload.nickname || '',
    payload.version || '',
    payload.ja3 || '',
    payload.xuid || '',
    payload.uuid || '',
  ].join('|');
  return 'dev_' + sha256(parts).slice(0, 32);
}

function walletAddress(deviceId) {
  return 'NXC-' + sha256(deviceId).slice(0, 8).toUpperCase() + '-' + sha256(deviceId + 'salt').slice(0, 4).toUpperCase();
}

// Проверка подписи серверного события: HMAC(данные + nonce + timestamp, api_key сервера)
function verifyServerSignature({ serverApiKey, body, nonce, timestamp, signature }) {
  if (!serverApiKey || !body || !nonce || !timestamp || !signature) return { ok: false, reason: 'missing_fields' };
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > 30) return { ok: false, reason: 'timestamp_expired' };
  const expected = hmac(serverApiKey, JSON.stringify(body) + nonce + timestamp);
  if (!timingSafeEqual(expected, signature)) return { ok: false, reason: 'bad_signature' };
  return { ok: true };
}

// VPN-детект (заготовка): VPN меняет IP, но не HWID. Если HWID старый, а IP новый — тот же человек.
function vpnCheck({ knownDevice, ip, asn, ipReputation }) {
  if (!knownDevice) return { isVpn: false, action: 'new_device' };
  if (knownDevice.lastIp && knownDevice.lastIp !== ip) {
    // IP сменился, но device_id тот же — это VPN/смена сети, не новый кошелёк
    return { isVpn: true, action: 'same_device_new_ip', note: 'кошелёк не пересоздаётся, лимит сохраняется' };
  }
  if (asn && /vpn|proxy|hosting/i.test(asn)) return { isVpn: true, action: 'asn_flag' };
  if (ipReputation === 'bad') return { isVpn: true, action: 'ip_reputation_bad' };
  return { isVpn: false, action: 'ok' };
}

module.exports = { sha256, hmac, timingSafeEqual, deviceFingerprint, walletAddress, verifyServerSignature, vpnCheck };
