// electron/server/device.js —— 设备标识（后端接口需要 dev/uuid/mid/mac/webgl）
import crypto from 'node:crypto';
import store from '../store.js';

const randomString = (len) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = '';
    const buf = crypto.randomBytes(len);
    for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
    return out;
};

const getGuid = () => {
    const hex = crypto.randomBytes(16).toString('hex'); // 32 位
    const pick = (s, n) => parseInt(s.slice(0, n), 16);
    return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        '4' + hex.slice(13, 16),
        ((pick(hex.slice(16, 18), 2) & 0x3f) | 0x80).toString(16) + hex.slice(18, 20),
        hex.slice(20, 32)
    ].join('-');
};

// 酷狗 mid 由 uuid 计算：MD5(uuid) 的每一位再 MD5
const calculateMid = (guid) => {
    const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
    const base = md5(guid);
    let out = '';
    for (const ch of base) out += md5(ch).slice(0, 1);
    return out;
};

const generateWebGLHash = () => {
    const seeds = ['WebKit', 'Mozilla', 'ANGLE', 'Apple GPU', 'Metal', 'Safari'];
    return crypto.createHash('md5').update(seeds.join('|') + Math.random()).digest('hex');
};

export const generateDevice = () => {
    const uuid = getGuid();
    const device = {
        dev: randomString(10),
        uuid,
        mac: '02:00:00:00:00:00',
        mid: calculateMid(uuid),
        webgl: generateWebGLHash(),
        dfid: ''   // 由 register_dev 申请，取流必需
    };
    store.set('device', device);
    return device;
};

let cached = null;
export const getDevice = () => {
    if (cached) return cached;
    cached = store.get('device') || generateDevice();
    if (cached.dfid === undefined) cached.dfid = '';
    return cached;
};

export const setDfid = (dfid) => {
    if (!dfid) return;
    const dev = getDevice();
    dev.dfid = dfid;
    store.set('device', dev);
};

export const resetDevice = () => {
    cached = null;
    return generateDevice();
};

export default getDevice;
