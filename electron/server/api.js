// electron/server/api.js —— 基于 MoeKoeMusic 的 kugoumusicapi 后端（本地 HTTP 服务）
// 前端与主进程都通过 http://127.0.0.1:<port> 访问，接口名与 MoeKoeMusic 保持一致。
import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import store from '../store.js';
import { getDevice, setDfid } from './device.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 概念版（lite）平台：免费听歌与每日 VIP 领取都依赖这个概念版标识
process.env.platform = process.env.platform || 'lite';

let api = null;
const loadApi = () => {
    if (api) return api;
    const vendorMain = path.join(__dirname, '../../vendor/kugoumusicapi/main.js');
    api = require(vendorMain);
    return api;
};

const SKIP = ['createRequest', 'createCloudRequest', 'startService', 'getModulesDefinitions', 'startService'];
const buildModules = () => {
    const apiObj = loadApi();
    const defs = [];
    for (const key of Object.keys(apiObj)) {
        if (SKIP.includes(key)) continue;
        if (typeof apiObj[key] !== 'function') continue;
        defs.push({ identifier: key, route: `/${key.replace(/_/g, '/')}`, module: apiObj[key] });
    }
    return defs;
};

const parseCookieStr = (cookie) => {
    if (!cookie) return {};
    if (typeof cookie !== 'string') return cookie;
    const out = {};
    for (const part of cookie.split(';')) {
        const idx = part.indexOf('=');
        if (idx < 0) continue;
        out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
    return out;
};

// 把前端 Authorization: token=..;userid=.. 解析成 cookie
const fromAuthHeader = (header) => {
    if (!header) return {};
    const out = {};
    for (const part of String(header).split(';')) {
        const [k, ...rest] = part.split('=');
        if (!k) continue;
        const key = k.trim();
        const val = rest.join('=').trim();
        if (key === 'token') out.token = val;
        else if (key === 'userid') out.userid = val;
        else if (key === 'dfid') out.dfid = val;
        else if (key === 't1') out.t1 = val;
        else if (key === 'KUGOU_API_MID') out.KUGOU_API_MID = val;
        else if (key === 'KUGOU_API_GUID') out.KUGOU_API_GUID = val;
        else if (key === 'KUGOU_API_DEV') out.KUGOU_API_DEV = val;
        else if (key === 'KUGOU_API_MAC') out.KUGOU_API_MAC = val;
    }
    return out;
};

export const createApiServer = async (port = 6521) => {
    const app = express();
    app.set('trust proxy', true);
    app.use(express.json({ limit: '16mb' }));
    app.use(express.urlencoded({ extended: false, limit: '5mb' }));

    app.use((req, res, next) => {
        res.set({
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Authorization,X-Requested-With,Content-Type,Cache-Control',
            'Access-Control-Allow-Methods': 'PUT,POST,GET,DELETE,OPTIONS',
            'Content-Type': 'application/json; charset=utf-8',
            'X-Powered-By': 'cool-music'
        });
        if (req.method === 'OPTIONS') return res.status(204).end();
        next();
    });

    // 健康检查 + 已登录信息
    app.get('/__health', (_req, res) => res.json({ ok: true, app: 'cool-music', version: '1.0.0' }));

    // 音频代理：把酷狗 CDN 的流通过本地转发，解决渲染进程的 CORS / 跨域播放限制
    // 音频代理：流式转发，不再缓冲整个文件（原实现要等全量下载完才响应，首次播放很慢）
    app.get('/__proxy', async (req, res) => {
        const target = req.query.url;
        if (!target) return res.status(400).json({ error: 'missing url' });
        try {
            const upstream = await fetch(target, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
                    Referer: 'https://www.kugou.com/',
                    Range: req.headers.range || ''
                }
            });

            res.status(upstream.status);
            for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
                const v = upstream.headers.get(h);
                if (v) res.set(h, v);
            }
            res.set('Access-Control-Allow-Origin', '*');
            res.set('Cache-Control', 'no-store');
            res.set('Connection', 'keep-alive');

            if (!upstream.body) return res.end();

            // 边下边发：拿到第一个 chunk 就立刻写给播放器
            const reader = upstream.body.getReader();
            const pump = async () => {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (!res.write(Buffer.from(value))) {
                        // 客户端跟不上时等 drain，避免内存堆积
                        await new Promise((r) => res.once('drain', r));
                    }
                }
                res.end();
            };
            req.on('close', () => { reader.cancel().catch(() => {}); });
            await pump();
        } catch (e) {
            if (!res.headersSent) res.status(502).json({ error: String(e?.message || e) });
            else res.end();
        }
    });

    // 封面代理：QQ音乐风格界面里大量封面图，同样避免 CORS 问题
    app.get('/__img', async (req, res) => {
        const target = req.query.url;
        if (!target) return res.status(400).end();
        try {
            const upstream = await fetch(target, { headers: { Referer: 'https://www.kugou.com/' } });
            const type = upstream.headers.get('content-type') || 'image/jpeg';
            const buf = Buffer.from(await upstream.arrayBuffer());
            res.set('Content-Type', type);
            res.set('Access-Control-Allow-Origin', '*');
            res.set('Cache-Control', 'public, max-age=86400');
            res.end(buf);
        } catch {
            res.status(502).end();
        }
    });

    const modules = buildModules();
    const routeMap = new Map(modules.map((m) => [m.route, m]));

    // 云盘上传：接收音频文件二进制 body（Content-Type: application/octet-stream），
    // 转交给 user_cloud_upload 模块完成「匹配曲库 → 分片上传 → 写入云盘」全流程。
    // 该路由必须注册在下面的通用模块路由之前，否则二进制体不会经过 express.raw。
    const rawUpload = express.raw({ type: 'application/octet-stream', limit: '500mb' });
    app.post('/user/cloud/upload', rawUpload, async (req, res) => {
        try {
            const dev = getDevice();
            const auth = fromAuthHeader(req.headers.authorization);
            const queryCookie = parseCookieStr(req.query.cookie);
            const cookie = {
                ...dev,
                KUGOU_API_DEV: dev.dev,
                KUGOU_API_GUID: dev.uuid,
                KUGOU_API_MAC: dev.mac,
                KUGOU_API_MID: dev.mid,
                KUGOU_API_PLATFORM: process.env.platform || 'lite',
                KUGOU_API_WEBGL: dev.webgl,
                ...queryCookie,
                ...auth
            };
            const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
            if (!file.length) {
                return res.status(400).json({ status: 0, error_msg: '请通过请求体传入文件二进制数据', data: null });
            }
            const { cookie: _qc, ...restQuery } = req.query;
            const payload = {
                ...restQuery,
                cookie,
                data: file
            };
            const uploadMod = loadApi().user_cloud_upload;
            const result = await uploadMod(payload, (config) => {
                config.ip = req.ip === '::1' ? '127.0.0.1' : (req.ip || '127.0.0.1').replace('::ffff:', '');
                const reqFn = require(path.join(__dirname, '../../vendor/kugoumusicapi/util/request.js')).createRequest;
                return reqFn(config);
            });
            if (result?.headers) res.set(result.headers);
            // 上游返回非 200 时仍把它的业务体原样回给前端，便于提示具体失败原因
            const httpStatus = result?.status && result.status >= 200 && result.status < 600 ? result.status : 200;
            res.status(httpStatus).send(result?.body ?? {});
        } catch (e) {
            res.status(500).json({ status: 0, error_code: -1, error_msg: String(e?.message || e), data: null });
        }
    });

    // 设备标识：/song/url 内部会自动生成随机 dfid；
    // 这里不强行注入 dfid，避免把 uuid 当 dfid 使用后触发腾讯风控。
    const ensureDfid = async () => false;

    await ensureDfid();

    for (const mod of modules) {
        app.all(mod.route, async (req, res) => {
            const dev = getDevice();
            const auth = fromAuthHeader(req.headers.authorization);
            const queryCookie = parseCookieStr(req.query.cookie);
            const bodyCookie = parseCookieStr(req.body?.cookie);

            const cookie = {
                ...dev,
                KUGOU_API_DEV: dev.dev,
                KUGOU_API_GUID: dev.uuid,
                KUGOU_API_MAC: dev.mac,
                KUGOU_API_MID: dev.mid,
                KUGOU_API_PLATFORM: process.env.platform || 'lite',
                KUGOU_API_WEBGL: dev.webgl,
                ...queryCookie,
                ...bodyCookie,
                ...auth
            };

            const { cookie: _qc, ...restQuery } = req.query;
            const { cookie: _bc, ...restBody } = req.body || {};
            const payload = {
                ...restQuery,
                ...restBody,
                cookie
            };

            try {
                const result = await mod.module(payload, (config) => {
                    config.ip = req.ip === '::1' ? '127.0.0.1' : (req.ip || '127.0.0.1').replace('::ffff:', '');
                    const reqFn = require(path.join(__dirname, '../../vendor/kugoumusicapi/util/request.js')).createRequest;
                    return reqFn(config);
                });
                if (Array.isArray(result?.cookie)) {
                    res.set('Set-Cookie', result.cookie.map((c) => `${c}; PATH=/`));
                }
                if (result?.headers) res.set(result.headers);
                res.status(result?.status || 200).send(result?.body ?? {});
            } catch (e) {
                if (e?.body) return res.status(e.status || 502).send(e.body);
                res.status(500).send({ status: 0, error_code: -1, error_msg: String(e?.message || e), data: null });
            }
        });
    }

    // 兜底：未匹配的接口
    app.all('*', (req, res) => {
        res.status(404).json({ status: 0, error_code: 404, error_msg: `接口不存在: ${req.path}`, data: null });
    });

    return new Promise((resolve, reject) => {
        const server = app.listen(port, '127.0.0.1', () => {
            console.log(`[cool-music] api server on http://127.0.0.1:${port} (${modules.length} 个接口)`);
            resolve({ server, port, count: modules.length });
        });
        server.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.warn(`[cool-music] 端口 ${port} 被占用，改用随机端口`);
                const s2 = app.listen(0, '127.0.0.1', () => {
                    resolve({ server: s2, port: s2.address().port, count: modules.length });
                });
                s2.on('error', reject);
            } else {
                reject(err);
            }
        });
    });
};

export default createApiServer;
