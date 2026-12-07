// test/reporter.js
// Reporter แบบกำหนดเองสำหรับ test/exam.test.js
//  - พิมพ์ผลทีละเทสต์ พร้อมสาเหตุที่ล้มแบบสั้น ๆ (1 บรรทัด)
//  - ปิดท้ายด้วยตารางสรุปผลแยกตามข้อ + คะแนนโดยประมาณ + รายการที่ล้มพร้อมสาเหตุ
// ใช้ผ่าน: npm test  (หรือ node --test --test-reporter=./test/reporter.js test/exam.test.js)

const GROUPS = {
    1: {title: 'ข้อ 1  แก้ import', max: 5},
    2: {title: 'ข้อ 2  Brand CRUD + Validation + Exception', max: 20},
    3: {title: 'ข้อ 3  Brand list: pagination + filter', max: 25},
    4: {title: 'ข้อ 4  GET /brands/:id/products', max: 20},
    5: {title: 'ข้อ 5  Product filter + sort', max: 15},
    6: {title: 'ข้อ 6  hasNextPage', max: 10},
    7: {title: 'ข้อ 7  PATCH /products/:id', max: 5},
    code: {title: 'ตรวจโค้ด (เกณฑ์หักคะแนน)', max: null},
};

const MAX_LEN = 95;
const cut = (s, n = MAX_LEN) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const fmt = v => (typeof v === 'string' ? JSON.stringify(v) : String(v));
const isPrim = v => ['string', 'number', 'boolean', 'undefined'].includes(typeof v) || v === null;

// ย่อ error ให้เหลือบรรทัดเดียวที่อ่านแล้วรู้ว่าผิดอะไร
function shortError(err) {
    if (!err) return 'ล้มเหลว';
    const e = err.cause ?? err;
    const msg = String(e.message ?? e);

    const route = msg.match(/Cannot (GET|POST|PUT|PATCH|DELETE) (\S+?)(?:<|\s|$)/);
    if (route) return `ยังไม่มี route ${route[1]} ${route[2]}`;

    const status = msg.match(/status=(\d+)/)?.[1];
    const generated = msg.startsWith('status=') || msg.startsWith('Expected values to be strictly equal');
    if (e.code === 'ERR_ASSERTION' && generated && isPrim(e.actual) && isPrim(e.expected)
        && ['strictEqual', '==='].includes(e.operator)) {
        const hint = status && String(e.actual) !== status ? ` (HTTP ${status})` : '';
        return cut(`ได้ ${fmt(e.actual)} แต่ต้องเป็น ${fmt(e.expected)}${hint}`);
    }

    // ข้อความที่เราเขียนเองใน assert: "สาเหตุสั้น | รายละเอียดยาว" แสดงเฉพาะส่วนแรก
    const first = (msg.split('\n').find(l => l.trim()) ?? msg).split(' | ')[0];
    if (e.code === 'ERR_ASSERTION') {
        return cut(/^status=\d+/.test(first) ? `HTTP ${status} ไม่ตรงที่คาด` : first);
    }
    if (/before hook|hook/i.test(msg)) return cut(`hook ล้ม: ${first}`);
    return cut(`${e.name ?? 'Error'}: ${first}`);
}

const groupOf = name => {
    const m = name.match(/^(\d)\./);
    return m ? Number(m[1]) : 'code';
};
const isExtra = name => name.includes('เพิ่มเติม');
const num = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default async function* reporter(source) {
    const results = []; // {group, name, ok, skip, extra, reason}

    for await (const {type, data} of source) {
        if (type === 'test:stderr' || type === 'test:stdout') {
            // ส่งต่อเฉพาะข้อความเตือนที่เทสต์เขียนเอง (เช่น พบ server เก่ารันอยู่)
            if (data.message.includes('⚠')) yield data.message;
            continue;
        }
        if (type !== 'test:pass' && type !== 'test:fail') continue;
        if (data.details?.type === 'suite') continue; // นับเฉพาะเทสต์จริง ไม่นับกลุ่ม describe

        const ok = type === 'test:pass';
        const skip = Boolean(data.skip || data.todo);
        const r = {
            group: groupOf(data.name), name: data.name, ok, skip,
            extra: isExtra(data.name),
            reason: ok ? '' : shortError(data.details?.error),
        };
        results.push(r);
        yield skip ? `  ﹣ ${r.name}  (ข้าม)\n`
            : ok ? `  ✔ ${r.name}\n`
                : `  ✖ ${r.name}\n      ↳ ${r.reason}\n`;
    }

    // ------------------------------------------------------------ สรุปท้ายสุด
    const line = '═'.repeat(78);
    let out = `\n${line}\n  สรุปผลทดสอบ\n${line}\n`;
    let score = 0, scoreMax = 0;

    for (const key of [1, 2, 3, 4, 5, 6, 7, 'code']) {
        const g = GROUPS[key];
        const items = results.filter(r => r.group === key);
        if (!items.length) continue;
        const counted = items.filter(r => !r.extra && !r.skip);
        const pass = counted.filter(r => r.ok).length;
        const failedAll = items.filter(r => !r.ok && !r.skip);
        const mark = failedAll.length === 0 ? '✔' : pass === 0 && key !== 'code' ? '✖' : '▲';

        let pts = '';
        if (g.max !== null && counted.length) {
            const p = (g.max * pass) / counted.length;
            score += p;
            scoreMax += g.max;
            pts = `  ≈ ${num(p)}/${g.max} คะแนน`;
        }
        out += `\n ${mark} ${g.title}\n     ผ่าน ${pass}/${counted.length}${pts}`;
        const extras = items.filter(r => r.extra);
        if (extras.length) out += `   (เพิ่มเติม ${extras.filter(r => r.ok).length}/${extras.length})`;
        out += '\n';
        for (const f of failedAll) out += `       ✖ ${f.name.split(' ')[0]}  ${f.reason}\n`;
    }

    const total = results.filter(r => !r.skip).length;
    const passed = results.filter(r => !r.skip && r.ok).length;
    out += `\n${'─'.repeat(78)}\n`;
    out += `  รวม ผ่าน ${passed}/${total} เทสต์`;
    if (scoreMax) out += `   |   คะแนนโดยประมาณ ${num(score)}/${scoreMax}`;
    out += `\n  (คะแนนประมาณจากสัดส่วนเทสต์ที่ผ่านในแต่ละข้อ ไม่นับข้อ "เพิ่มเติม" และไม่หักคะแนนตรวจโค้ด ไม่ใช่คะแนนจริง)\n${line}\n`;
    yield out;
}
