// test/exam.test.js
// ชุดทดสอบข้อสอบจำลอง INT161 (ข้อ 1-7) ตามตาราง test case ใน INT161-Practical-Mock-Exam.md
//
// วิธีรัน (ที่โฟลเดอร์ prisma-practice):
//   npm test                          -> รันทั้งหมด
//   node --test --test-name-pattern="ข้อ 3" test/exam.test.js   -> รันเฉพาะข้อ 3
//
// - ถ้า server ยังไม่รัน (port 3000) ไฟล์นี้จะ start `node src/app.js` ให้เอง แล้วปิดตอนจบ
// - ถ้ามี server รันอยู่แล้ว จะยิงเข้า server นั้น (เปลี่ยน URL ด้วย BASE_URL=http://localhost:4000)
// - แถวที่เทสต์เขียน/ลบจริงมีเฉพาะที่ไฟล์นี้สร้างเอง: แบรนด์ชื่อขึ้นต้น "Zztest" และ sku ขึ้นต้น "ZZTEST"
//   (ห้ามใช้ prefix ที่มี _ หรือ % เพราะใน SQL LIKE มันเป็น wildcard จะลบข้อมูลจริงโดยไม่ตั้งใจ)
//   ข้อ 2.4-2.13 ใช้ชื่อแบรนด์เฉพาะของเทสต์แทนคำว่า "Nothing" จึงไม่แตะข้อมูลจริง ผลทดสอบเหมือนกัน
// - ค่าที่ใช้เทียบ (oracle) อ่านจาก DB ผ่าน Prisma ตรง ๆ ไม่พึ่งโค้ดที่กำลังเขียน

import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {prisma} from '../src/configs/prisma-client.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const TAG = Date.now();
const BRAND_PREFIX = 'Zztest';
const SKU_PREFIX = 'ZZTEST';
const NOTHING = `${BRAND_PREFIX} Nothing ${TAG}`; // แทนแบรนด์ "Nothing" ในโจทย์ข้อ 2.4-2.13

// ---------------------------------------------------------------- helpers

async function call(method, url, {json, raw, contentType} = {}) {
    const headers = {};
    let body;
    if (json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(json);
    } else if (raw !== undefined) {
        headers['Content-Type'] = contentType ?? 'text/plain';
        body = raw;
    }
    const res = await fetch(BASE + url, {method, headers, body});
    const text = await res.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch { /* ไม่ใช่ JSON (เช่น หน้า 404 HTML ของ Express) */
    }
    return {status: res.status, data, text};
}

const dbg = r => `status=${r.status} body=${r.text.slice(0, 300)}`;
const expectStatus = (r, code) => assert.equal(r.status, code, dbg(r));
const expectErrorCode = (r, code) => assert.equal(r.data?.error?.code, code, dbg(r));

function expectValidationFailed(r, pathName) {
    expectStatus(r, 400);
    assert.equal(r.data?.code, 'VALIDATION_FAILED', dbg(r));
    if (pathName) {
        assert.ok(
            r.data.error.some(e => e.path === pathName),
            `400 แล้ว แต่ error ไม่มี path "${pathName}" (ได้ ${r.data.error.map(e => `"${e.path}"`).join(', ')}) | ${dbg(r)}`,
        );
    }
}

function expectSuccess(r, code = 200) {
    expectStatus(r, code);
    assert.equal(r.data?.success, true, `response ไม่ใช่รูปแบบ apiResponse (ต้องมี success: true) | ${dbg(r)}`);
    assert.ok(r.data.timestamp, `response ไม่มี timestamp | ${dbg(r)}`);
}

function expectPagination(r) {
    assert.ok(r.data?.pagination, `response ไม่มี pagination | ${dbg(r)}`);
    assert.deepEqual(
        Object.keys(r.data.pagination).sort(),
        ['hasNextPage', 'hasPrevPage', 'limit', 'page', 'total', 'totalPages'],
    );
}

const sameKeys = (obj, keys) =>
    assert.deepEqual(Object.keys(obj).sort(), [...keys].sort(), `keys ที่ได้: ${Object.keys(obj)}`);

const cmpId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// oracle: อ่านสดจาก DB ทุกครั้งที่ใช้ (เพราะข้อมูลเปลี่ยนระหว่างเทสต์)
async function oracleBrands() {
    const rows = await prisma.brands.findMany({include: {_count: {select: {products: true}}}});
    return rows.map(({_count, ...b}) => ({...b, productCount: _count.products}));
}

async function oracleProducts() {
    const rows = await prisma.products.findMany();
    return rows.map(p => ({...p, price: Number(p.price.toString())}));
}

// ---------------------------------------------------------------- server + fixtures

let serverProc = null;
let tmpBrand, emptyBrand, tmpProduct;

async function serverIsUp() {
    try {
        await fetch(BASE + '/products');
        return true;
    } catch {
        return false;
    }
}

async function startServerIfNeeded() {
    if (await serverIsUp()) {
        console.warn(`\n⚠ พบ server รันอยู่ที่ ${BASE} จะยิงเข้า server นั้น ถ้าเป็นโค้ดเก่าที่ยังไม่ restart ผลจะไม่ตรง` +
            ' ให้ปิด server ของตัวเองก่อนรัน npm test เพื่อให้เทสต์ start โค้ดล่าสุดให้เอง\n');
        return;
    }
    serverProc = spawn(process.execPath, ['src/app.js'], {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe']});
    let log = '';
    serverProc.stderr.on('data', d => (log += d));
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`start server ไม่สำเร็จใน 20 วินาที\n${log}`)), 20000);
        serverProc.stdout.on('data', d => {
            log += d;
            if (String(d).includes('listening')) {
                clearTimeout(timer);
                resolve();
            }
        });
        serverProc.on('exit', code => {
            clearTimeout(timer);
            reject(new Error(`server ปิดตัวเอง (exit ${code}) ตั้งแต่ start ให้ดู error ด้านล่าง\n${log}`));
        });
    });
}

async function cleanup() {
    // ลบเฉพาะแถวของเทสต์ (prefix ไม่มี _ หรือ % จึงไม่ติด wildcard ของ LIKE)
    await prisma.products.deleteMany({where: {sku: {startsWith: SKU_PREFIX}}});
    await prisma.brands.deleteMany({where: {name: {startsWith: BRAND_PREFIX}}});
}

before(async () => {
    await cleanup();
    tmpBrand = await prisma.brands.create({
        data: {name: `${BRAND_PREFIX} brand ${TAG}`, countryOfOrigin: 'Testland'},
    });
    emptyBrand = await prisma.brands.create({
        data: {name: `${BRAND_PREFIX} empty ${TAG}`, countryOfOrigin: 'Testland'},
    });
    tmpProduct = await prisma.products.create({
        data: {
            sku: `${SKU_PREFIX}-${TAG}`, name: 'Test Phone', brandId: tmpBrand.id,
            category: 'Smartphone', price: '1.00', ramGb: 1, storageGb: 1, color: 'Black',
        },
    });
    await startServerIfNeeded();
});

after(async () => {
    await cleanup();
    await prisma.$disconnect();
    if (serverProc) serverProc.kill();
});

// ---------------------------------------------------------------- ข้อ 1

describe('ข้อ 1: import brand-schema ได้', () => {
    it('1.1 import brandCreateSchema, brandUpdateSchema, brandQuerySchema ได้', async () => {
        const m = await import('../src/schemas/brand-schema.js');
        for (const name of ['brandCreateSchema', 'brandUpdateSchema', 'brandQuerySchema']) {
            assert.ok(m[name], `ไม่พบ export ${name}`);
        }
    });
});

// ---------------------------------------------------------------- ข้อ 2

describe('ข้อ 2: Brand CRUD + Validation + Exception', () => {
    const state = {nothingId: null};

    it('2.1 GET /brands/:id → 200, มี productCount เป็นตัวเลข, ไม่มี _count', async () => {
        const brands = await oracleBrands();
        const target = brands
            .filter(b => !b.name.startsWith(BRAND_PREFIX))
            .sort((a, b) => b.productCount - a.productCount)[0];
        const r = await call('GET', `/brands/${target.id}`);
        expectSuccess(r);
        assert.equal(typeof r.data.data.productCount, 'number', dbg(r));
        assert.equal(r.data.data.productCount, target.productCount);
        assert.ok(!('_count' in r.data.data), 'response ห้ามมี _count');
        for (const k of ['id', 'name', 'countryOfOrigin', 'website', 'isActive']) {
            assert.ok(k in r.data.data, `ต้องมี field ${k}`);
        }
    });

    it('2.2 GET /brands/999999 → 404 NOT_FOUND + message ตามโจทย์', async () => {
        const r = await call('GET', '/brands/999999');
        expectStatus(r, 404);
        expectErrorCode(r, 'NOT_FOUND');
        assert.equal(r.data.error.message, 'No brand found with id 999999');
    });

    it('2.3 GET /brands/abc → 400 VALIDATION_FAILED (params.id)', async () => {
        expectValidationFailed(await call('GET', '/brands/abc'), 'params.id');
    });

    it('2.4 POST /brands (แบรนด์ใหม่) → 201, isActive = true', async () => {
        const r = await call('POST', '/brands', {
            json: {name: NOTHING, countryOfOrigin: 'United Kingdom', website: 'https://nothing.tech'},
        });
        expectSuccess(r, 201);
        assert.equal(r.data.data.isActive, true);
        assert.equal(r.data.data.name, NOTHING);
        state.nothingId = r.data.data.id;
    });

    it('2.5 POST ซ้ำ → 409 UNIQUE_CONFLICT', async () => {
        const r = await call('POST', '/brands', {
            json: {name: NOTHING, countryOfOrigin: 'United Kingdom', website: 'https://nothing.tech'},
        });
        expectStatus(r, 409);
        expectErrorCode(r, 'UNIQUE_CONFLICT');
    });

    it('2.6 POST มี key แปลก isAdmin → 400', async () => {
        expectValidationFailed(await call('POST', '/brands', {
            json: {name: 'A', countryOfOrigin: 'B', isAdmin: true},
        }));
    });

    it('2.7 POST website ftp:// → 400 (body.website)', async () => {
        expectValidationFailed(await call('POST', '/brands', {
            json: {name: 'X', countryOfOrigin: 'UK', website: 'ftp://x.com'},
        }), 'body.website');
    });

    it('2.8 POST text/plain → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
        const r = await call('POST', '/brands', {raw: 'hello', contentType: 'text/plain'});
        expectStatus(r, 415);
        expectErrorCode(r, 'UNSUPPORTED_MEDIA_TYPE');
    });

    it('2.9 PATCH body {} → 400 (At least one field is required)', async () => {
        assert.ok(state.nothingId, 'ต้องผ่าน 2.4 ก่อน (ยังไม่มี id ของ Nothing)');
        const r = await call('PATCH', `/brands/${state.nothingId}`, {json: {}});
        expectValidationFailed(r);
        assert.ok(r.text.includes('At least one field is required'), dbg(r));
    });

    it('2.10 PATCH {"isActive":false} → 200, isActive = false', async () => {
        assert.ok(state.nothingId, 'ต้องผ่าน 2.4 ก่อน');
        const r = await call('PATCH', `/brands/${state.nothingId}`, {json: {isActive: false}});
        expectSuccess(r);
        assert.equal(r.data.data.isActive, false);
    });

    it('2.11 PATCH /brands/999999 → 404 NOT_FOUND', async () => {
        const r = await call('PATCH', '/brands/999999', {json: {isActive: false}});
        expectStatus(r, 404);
        expectErrorCode(r, 'NOT_FOUND');
    });

    it('2.12 DELETE แบรนด์ที่มีสินค้า → 409 RELATION_CONFLICT', async () => {
        // ใช้แบรนด์ชั่วคราวที่มีสินค้า 1 ชิ้น (ไม่แตะข้อมูลจริง)
        const r = await call('DELETE', `/brands/${tmpBrand.id}`);
        expectStatus(r, 409);
        expectErrorCode(r, 'RELATION_CONFLICT');
        const still = await prisma.brands.findUnique({where: {id: tmpBrand.id}});
        assert.ok(still, 'แบรนด์ต้องยังอยู่ใน DB');
    });

    it('2.13 DELETE Nothing → 204 ไม่มี body', async () => {
        assert.ok(state.nothingId, 'ต้องผ่าน 2.4 ก่อน');
        const r = await call('DELETE', `/brands/${state.nothingId}`);
        expectStatus(r, 204);
        assert.equal(r.text, '');
    });
});

// ---------------------------------------------------------------- ข้อ 3

describe('ข้อ 3: Brand list: pagination + filtering + relation count', () => {
    it('3.1 GET /brands → page 1 / limit 20, เรียง A→Z, item มีเฉพาะ 5 field', async () => {
        const r = await call('GET', '/brands');
        expectSuccess(r);
        expectPagination(r);
        assert.equal(r.data.pagination.page, 1);
        assert.equal(r.data.pagination.limit, 20);
        const items = r.data.data;
        const brands = await oracleBrands();
        assert.equal(items.length, Math.min(20, brands.length));
        assert.equal(r.data.pagination.total, brands.length);
        const byId = new Map(brands.map(b => [String(b.id), b]));
        for (const it of items) {
            sameKeys(it, ['id', 'name', 'countryOfOrigin', 'isActive', 'productCount']);
            assert.equal(it.productCount, byId.get(String(it.id))?.productCount, `productCount ผิด: ${JSON.stringify(it)}`);
        }
        // ลำดับที่ถูกต้องให้ DB ตัดสินเอง (collation ของ MySQL ต่างจาก JS sort)
        const expectedOrder = await prisma.brands.findMany({orderBy: {name: 'asc'}, take: 20, select: {id: true}});
        assert.deepEqual(items.map(i => String(i.id)), expectedOrder.map(b => String(b.id)), 'ต้องเรียงตาม name A→Z');
    });

    it('3.2 limit=4&page=2 → ไม่เกิน 4 รายการ, hasPrevPage = true', async () => {
        const r = await call('GET', '/brands?limit=4&page=2');
        expectSuccess(r);
        expectPagination(r);
        const total = (await oracleBrands()).length;
        assert.equal(r.data.data.length, Math.min(4, Math.max(0, total - 4)));
        assert.equal(r.data.pagination.hasPrevPage, true);
        assert.equal(r.data.pagination.page, 2);
        assert.equal(r.data.pagination.limit, 4);
    });

    it('3.3 isActive=false → ทุกรายการ false และ total = จำนวนที่กรองแล้ว', async () => {
        const r = await call('GET', '/brands?isActive=false');
        expectSuccess(r);
        const expected = (await oracleBrands()).filter(b => !b.isActive).length;
        assert.ok(r.data.data.every(b => b.isActive === false), 'ต้อง isActive = false ทุกรายการ');
        assert.equal(r.data.pagination.total, expected);
    });

    it('3.4 name=%20sam%20 → trim ช่องว่าง แล้วกรองด้วย contains', async () => {
        const r = await call('GET', '/brands?name=%20sam%20&limit=100');
        expectSuccess(r);
        const expected = (await oracleBrands()).filter(b => b.name.toLowerCase().includes('sam')).length;
        assert.ok(r.data.data.every(b => b.name.toLowerCase().includes('sam')), 'ทุกชื่อต้องมี "sam"');
        assert.equal(r.data.pagination.total, expected);
    });

    it('3.5 limit=2 → 400', async () => {
        expectValidationFailed(await call('GET', '/brands?limit=2'));
    });

    it('3.6 isActive=yes → 400', async () => {
        expectValidationFailed(await call('GET', '/brands?isActive=yes'));
    });

    it('3.7 foo=1 → 400 (unknown key)', async () => {
        expectValidationFailed(await call('GET', '/brands?foo=1'));
    });

    it('3.8 page=0 → 400', async () => {
        expectValidationFailed(await call('GET', '/brands?page=0'));
    });

    it('3.9 (เพิ่มเติม) countryOfOrigin กรองด้วย contains', async () => {
        const r = await call('GET', '/brands?countryOfOrigin=united&limit=100');
        expectSuccess(r);
        const expected = (await oracleBrands()).filter(b => b.countryOfOrigin.toLowerCase().includes('united')).length;
        assert.equal(r.data.pagination.total, expected);
    });
});

// ---------------------------------------------------------------- ข้อ 4

describe('ข้อ 4: GET /brands/:id/products', () => {
    const ITEM_KEYS = ['sku', 'name', 'price', 'color', 'stockQuantity', 'status'];

    async function pickBrand() {
        const brands = await oracleBrands();
        return brands
            .filter(b => !b.name.startsWith(BRAND_PREFIX))
            .sort((a, b) => b.productCount - a.productCount)[0];
    }

    it('4.1 GET /brands/:id/products → ของแบรนด์นั้นเท่านั้น, เรียง id น้อย→มาก, มี pagination', async () => {
        const b = await pickBrand();
        const r = await call('GET', `/brands/${b.id}/products`);
        expectSuccess(r);
        expectPagination(r);
        const expected = (await oracleProducts()).filter(p => p.brandId === b.id).sort(cmpId);
        assert.equal(r.data.pagination.total, expected.length);
        assert.deepEqual(r.data.data.map(i => i.sku), expected.slice(0, 20).map(p => p.sku));
        for (const it of r.data.data) sameKeys(it, ITEM_KEYS);
    });

    it('4.2 status=AVAILABLE&limit=4 → ไม่เกิน 4, ทุกรายการ AVAILABLE', async () => {
        const b = await pickBrand();
        const r = await call('GET', `/brands/${b.id}/products?status=AVAILABLE&limit=4`);
        expectSuccess(r);
        const expected = (await oracleProducts())
            .filter(p => p.brandId === b.id && p.status === 'AVAILABLE').sort(cmpId);
        assert.ok(r.data.data.length <= 4);
        assert.ok(r.data.data.every(i => i.status === 'AVAILABLE'));
        assert.equal(r.data.pagination.total, expected.length);
        assert.deepEqual(r.data.data.map(i => i.sku), expected.slice(0, 4).map(p => p.sku));
    });

    it('4.3 GET /brands/999999/products → 404 NOT_FOUND', async () => {
        const r = await call('GET', '/brands/999999/products');
        expectStatus(r, 404);
        expectErrorCode(r, 'NOT_FOUND');
        assert.equal(r.data.error.message, 'No brand found with id 999999');
    });

    it('4.4 แบรนด์ที่ไม่มีสินค้า → 200, data [] และ total 0', async () => {
        const r = await call('GET', `/brands/${emptyBrand.id}/products`);
        expectSuccess(r);
        assert.deepEqual(r.data.data, []);
        assert.equal(r.data.pagination.total, 0);
    });

    it('4.5 GET /brands/0/products → 400 (params.id)', async () => {
        expectValidationFailed(await call('GET', '/brands/0/products'), 'params.id');
    });

    it('4.6 ?status= (ว่าง) → 400 (query.status)', async () => {
        const b = await pickBrand();
        expectValidationFailed(await call('GET', `/brands/${b.id}/products?status=`), 'query.status');
    });

    it('4.7 (เพิ่มเติม) query แปลก foo=1 → 400 (strict object)', async () => {
        const b = await pickBrand();
        expectValidationFailed(await call('GET', `/brands/${b.id}/products?foo=1`));
    });
});

// ---------------------------------------------------------------- ข้อ 5

describe('ข้อ 5: Product filtering + sorting', () => {
    const time = p => (p.releaseDate ? p.releaseDate.getTime() : -Infinity);
    const cmpNum = (x, y) => (x === y ? 0 : x < y ? -1 : 1);
    const sorters = {
        id: cmpId,
        price_asc: (a, b) => cmpNum(a.price, b.price) || cmpId(a, b),
        price_desc: (a, b) => cmpNum(b.price, a.price) || cmpId(a, b),
        newest: (a, b) => cmpNum(time(b), time(a)) || cmpId(a, b),
    };

    async function check(qs, filter, sort = 'id') {
        const r = await call('GET', `/products?${qs}&limit=100`);
        expectSuccess(r);
        const expected = (await oracleProducts()).filter(filter).sort(sorters[sort]);
        assert.equal(r.data.pagination.total, expected.length, `total ไม่ตรง: ${dbg(r)}`);
        assert.deepEqual(
            r.data.data.map(i => i.sku),
            expected.slice(0, 100).map(p => p.sku),
            'ลำดับ/รายการสินค้าไม่ตรงกับที่ควรได้',
        );
    }

    it('5.1 inStock=true&sort=price_desc → ราคามาก→น้อย, ไม่มี stock 0', () =>
        check('inStock=true&sort=price_desc', p => p.stockQuantity > 0, 'price_desc'));

    it('5.2 category=Smartphone&inStock=false → category ตรง และ stock = 0', () =>
        check('category=Smartphone&inStock=false', p => p.category === 'Smartphone' && p.stockQuantity === 0));

    it('5.3 minPrice=50000&maxPrice=1000&sort=price_asc → สลับ min/max และเรียงน้อย→มาก', () =>
        check('minPrice=50000&maxPrice=1000&sort=price_asc', p => p.price >= 1000 && p.price <= 50000, 'price_asc'));

    it('5.4 sort=cheap → 400 (query.sort)', async () => {
        expectValidationFailed(await call('GET', '/products?sort=cheap'), 'query.sort');
    });

    it('5.5 inStock=1 → 400', async () => {
        expectValidationFailed(await call('GET', '/products?inStock=1'));
    });

    it('5.6 minPrice=100 (ไม่มี maxPrice) → 400 (ของเดิมต้องยังทำงาน)', async () => {
        expectValidationFailed(await call('GET', '/products?minPrice=100'));
    });

    it('5.7 (เพิ่มเติม) sort=newest → releaseDate ใหม่→เก่า, เท่ากันเรียง id', () =>
        check('sort=newest', () => true, 'newest'));

    it('5.8 (เพิ่มเติม) ไม่ส่ง sort → เรียงตาม id เหมือนเดิม', () =>
        check('page=1', () => true));

    it('5.9 (เพิ่มเติม) brandId เดิมยังกรองได้', async () => {
        const brand = (await oracleBrands()).sort((a, b) => b.productCount - a.productCount)[0];
        await check(`brandId=${brand.id}`, p => p.brandId === brand.id);
    });
});

// ---------------------------------------------------------------- ข้อ 6

describe('ข้อ 6: hasNextPage', () => {
    ['/products', '/brands'].forEach((endpoint, i) => {
        it(`6.${i + 1} ${endpoint}?limit=4 → หน้าแรก/ก่อนสุดท้าย hasNextPage = true, หน้าสุดท้าย = false`, async (t) => {
            const first = await call('GET', `${endpoint}?limit=4&page=1`);
            expectSuccess(first);
            expectPagination(first);
            const total = first.data.pagination.total;
            const lastPage = Math.ceil(total / 4);
            if (lastPage < 2) return t.skip('ข้อมูลน้อยกว่า 5 แถว ทดสอบหลายหน้าไม่ได้');

            const hasNext = async (page, expected) => {
                const r = page === 1 ? first : await call('GET', `${endpoint}?limit=4&page=${page}`);
                assert.equal(r.data?.pagination?.hasNextPage, expected,
                    `หน้า ${page}/${lastPage}: hasNextPage ต้องเป็น ${expected} แต่ได้ ${r.data?.pagination?.hasNextPage} | ${dbg(r)}`);
                return r;
            };
            await hasNext(1, true);
            if (lastPage > 2) await hasNext(lastPage - 1, true); // หน้าก่อนสุดท้าย
            const last = await hasNext(lastPage, false);
            assert.equal(last.data.pagination.hasPrevPage, true, `หน้าสุดท้าย hasPrevPage ต้องเป็น true | ${dbg(last)}`);
        });
    });
});

// ---------------------------------------------------------------- ข้อ 7

describe('ข้อ 7: PATCH /products/:id', () => {
    // โจทย์ใช้ /products/1 แต่เทสต์นี้ใช้สินค้าชั่วคราวที่สร้างเอง จะได้ไม่แก้ข้อมูลจริง

    it('7.1 PATCH {"stockQuantity":15} → 200, stockQuantity = 15', async () => {
        const r = await call('PATCH', `/products/${tmpProduct.id}`, {json: {stockQuantity: 15}});
        expectSuccess(r);
        assert.equal(r.data.data.stockQuantity, 15);
    });

    it('7.2 PATCH {"brandId":999999} → 409 RELATION_CONFLICT', async () => {
        const r = await call('PATCH', `/products/${tmpProduct.id}`, {json: {brandId: 999999}});
        expectStatus(r, 409);
        expectErrorCode(r, 'RELATION_CONFLICT');
    });

    it('7.3 PATCH /products/999999 → 404 NOT_FOUND', async () => {
        const r = await call('PATCH', '/products/999999', {json: {stockQuantity: 1}});
        expectStatus(r, 404);
        expectErrorCode(r, 'NOT_FOUND');
    });

    it('7.4 PATCH {"price":199.5} (number) → 400', async () => {
        expectValidationFailed(await call('PATCH', `/products/${tmpProduct.id}`, {json: {price: 199.5}}));
    });
});

// ---------------------------------------------------------------- ตรวจโค้ด (หักคะแนนตามเกณฑ์)

describe('ตรวจโค้ด: เกณฑ์หักคะแนน', () => {
    const read = f => readFileSync(path.join(ROOT, f), 'utf8');
    const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    for (const file of ['src/routes/brand-route.js', 'src/routes/product-route.js']) {
        it(`${file} ห้ามใช้ req.body / req.params / req.query ดิบ (−2 ต่อจุด)`, () => {
            const hits = stripComments(read(file)).match(/\breq\.(body|params|query)\b/g) ?? [];
            assert.equal(hits.length, 0, `พบ ${hits.length} จุด: ${hits.join(', ')}`);
        });

        it(`${file} ห้ามเขียน try/catch ตอบ error เอง (−2 ต่อจุด)`, () => {
            const hits = stripComments(read(file)).match(/\bcatch\s*[({]/g) ?? [];
            assert.equal(hits.length, 0, `พบ catch ${hits.length} จุด`);
        });
    }

    it('brand-service.js ใช้ $transaction (ข้อ 3) และ relation _count (ข้อ 2)', () => {
        const src = stripComments(read('src/services/brand-service.js'));
        assert.match(src, /\$transaction/, 'ข้อ 3 ต้องรวม findMany + count ใน prisma.$transaction');
        assert.match(src, /_count/, 'ต้องใช้ relation count ของ Prisma (_count)');
    });

    it('validate.js ยังตอบ 400 (ห้ามแก้เป็น 422)', () => {
        assert.match(read('src/middlewares/validate.js'), /status\(400\)/);
    });
});
