# INT161 ข้อสอบภาคปฏิบัติ (ข้อสอบจำลอง)

**หัวข้อ:** Prisma (Pagination, Data Filtering, Relations) · Input Validation (Zod) · Exception Handler
**Template:** `prisma-example` (Express 5, Prisma 7 + `@prisma/adapter-mariadb`, MySQL, Zod 4, http-status)
**คะแนนเต็ม:** 100 คะแนน · **เวลาที่แนะนำ:** 90 นาที (ถ้าห้องสอบจริงให้เวลาต่างจากนี้ ให้ปรับตาม)

> ข้อสอบชุดนี้เป็นข้อสอบฝึกที่ออกจาก Project Template ที่ได้รับ ไม่ใช่ข้อสอบจริงของรายวิชา

---

## 0. เตรียมเครื่อง (0 คะแนน แต่ต้องทำก่อน)

1. แตก zip แล้ว `cd prisma-example`
2. `npm install`
3. ตรวจ `.env` (`DATABASE_URL`) และค่าใน `src/configs/prisma-client.js` ให้ตรงกับ MySQL ของเครื่อง (database `mobile_distributor` ต้องมีตาราง `brands` และ `products` พร้อมข้อมูล)
4. `npx prisma generate` (ต้องได้โฟลเดอร์ `src/generated/prisma`)
5. รัน `node src/app.js` → ต้องเห็น `Example app listening on port 3000`
6. ลอง `GET http://localhost:3000/products` ต้องได้ JSON ที่มี `pagination`

> `prisma-client.js` import ไฟล์ `client.ts` ตรง ๆ จึงต้องใช้ Node.js ที่รัน TypeScript ได้เอง (เช่น 22.18+ หรือ 23.6+)
> ถ้าขั้นที่ 5 พังตั้งแต่เริ่ม ให้ไปทำ **ข้อ 1** ก่อน

---

## สิ่งที่ Template มีให้แล้ว (อ่านก่อนเริ่ม)

| ไฟล์ | มีอะไร | ใช้ทำอะไรในข้อสอบ |
|---|---|---|
| `middlewares/validate.js` | `validate({ body, params, query })` ไม่ผ่าน → **400** `VALIDATION_FAILED` · ผ่าน → `res.locals.input` | ทุกข้อที่รับ input |
| `middlewares/validate.js` | `requireJson` → **415** `UNSUPPORTED_MEDIA_TYPE` ถ้าไม่ใช่ `application/json` | POST / PATCH |
| `middlewares/error-handler.js` | `AppError(statusCode, message)` + `errorHandler` แปลง Prisma error: `P2002 → 409 UNIQUE_CONFLICT`, `P2003 → 409 RELATION_CONFLICT`, `P2025 → 404 NOT_FOUND` | ทุกข้อ |
| `routes/api-response.js` | `apiResponse(res, data, pagination?, status?)` | ทุก response ที่สำเร็จ (ยกเว้น 204) |
| `schemas/common-schema.js` | `idSchema`, `idParamsSchema`, `text()`, `priceSchema`, `dateSchema`, `paginationFields` (page ≥ 1, **limit 4–100**, default 1/20), `booleanQuery`, `nonEmptyPatch` | สร้าง schema ใหม่ |
| `schemas/brand-schema.js` | `brandCreateSchema`, `brandUpdateSchema`, `brandQuerySchema` (**ยังไม่ถูกใช้**) | ข้อ 2–3 |
| `products` module | ทำครบแล้ว (list + filter + pagination, get by id + include brand, create, update, delete) | **ใช้เป็นตัวอย่าง** |

> **สำคัญ:** ใน template นี้ validation ที่ไม่ผ่านตอบ **400** (ไม่ใช่ 422 แบบในสไลด์) ห้ามแก้ `validate.js` ให้เป็นอย่างอื่น

### รูปแบบ Response ที่ต้องใช้

**สำเร็จ** (จาก `apiResponse`)
```json
{ "success": true, "data": { }, "timestamp": "..." }
```

**สำเร็จแบบแบ่งหน้า**
```json
{
  "success": true,
  "data": [ ],
  "pagination": { "page": 1, "limit": 20, "total": 12, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false },
  "timestamp": "..."
}
```

**Validation ไม่ผ่าน** (จาก `validate`)
```json
{ "success": false, "code": "VALIDATION_FAILED", "error": [ { "path": "...", "message": "..." } ] }
```

**Error อื่น ๆ** (จาก `errorHandler`)
```json
{ "success": false, "error": { "code": "NOT_FOUND", "message": "..." }, "timestamp": "..." }
```

---

## ข้อ 1: แก้ Template ให้ import ได้ (5 คะแนน)

เมื่อ `brand-route.js` เริ่ม import `schemas/brand-schema.js` โปรแกรมจะ crash ตั้งแต่ start

**งาน:** หาสาเหตุใน `src/schemas/brand-schema.js` แล้วแก้ให้ import schema ทั้งหมดได้ โดย **ไม่สร้างไฟล์ใหม่** และไม่แก้ `common-schema.js`

**เกณฑ์:** import `brandCreateSchema`, `brandUpdateSchema`, `brandQuerySchema` จาก route ได้และ server start ได้

---

## ข้อ 2: Brand CRUD + Validation + Exception (20 คะแนน)

ตอนนี้ `routes/brand-route.js` ใช้ `req.body` / `req.params` ดิบ และไม่มีการจัดการ "ไม่พบข้อมูล" ให้ปรับ **brand module** (`brand-route.js`, `brand-service.js`) ตามนี้

| Endpoint | Validation | ผลเมื่อสำเร็จ |
|---|---|---|
| `GET /brands/:id` | `params: idParamsSchema` | **200** `apiResponse` · data มี field ของ brand ทุกตัว **และ** `productCount` (จำนวนสินค้าของแบรนด์นั้น) |
| `POST /brands` | `requireJson` + `body: brandCreateSchema` | **201** `apiResponse` · data = brand ที่สร้าง |
| `PATCH /brands/:id` (สร้างใหม่ แทน `PUT`) | `requireJson` + `params: idParamsSchema` + `body: brandUpdateSchema` | **200** `apiResponse` · data = brand หลังแก้ |
| `DELETE /brands/:id` | `params: idParamsSchema` | **204** ไม่มี body |

**กฎ:**
- ใน handler ให้อ่านค่าจาก `res.locals.input` เท่านั้น ห้ามใช้ `req.body` / `req.params`
- `GET /brands/:id` ไม่พบ → service ต้อง `throw new AppError(404, 'No brand found with id <id>')`
- `productCount` ต้องได้มาจาก **Prisma relation count ใน query เดียวกัน** (ห้าม query `products` แยกแล้วนับด้วย `.length`) และ response **ห้ามมี** key `_count`
- error ที่มาจาก Prisma (ชื่อซ้ำ, id ไม่มี, ลบแล้วติด FK) ให้ส่งไปให้ `errorHandler` จัดการ ห้ามเขียน `try/catch` แล้วตอบเองใน route

**Test cases ที่ต้องผ่าน**

| # | Request | Expected |
|---|---|---|
| 2.1 | `GET /brands/1` (id ที่มีอยู่) | 200, `data.productCount` เป็นตัวเลข |
| 2.2 | `GET /brands/999999` | 404, `error.code = "NOT_FOUND"` |
| 2.3 | `GET /brands/abc` | 400 `VALIDATION_FAILED` (path `params.id`) |
| 2.4 | `POST /brands` body `{"name":"Nothing","countryOfOrigin":"United Kingdom","website":"https://nothing.tech"}` | 201, `data.isActive = true` (ค่า default จาก DB) |
| 2.5 | ส่ง 2.4 ซ้ำอีกครั้ง | 409 `UNIQUE_CONFLICT` |
| 2.6 | `POST /brands` body `{"name":"A","countryOfOrigin":"B","isAdmin":true}` | 400 (unknown key `isAdmin`) |
| 2.7 | `POST /brands` body `{"name":"X","countryOfOrigin":"UK","website":"ftp://x.com"}` | 400 (path `body.website`) |
| 2.8 | `POST /brands` ส่ง body เป็น `text/plain` | 415 `UNSUPPORTED_MEDIA_TYPE` |
| 2.9 | `PATCH /brands/<id ของ Nothing>` body `{}` | 400 (`At least one field is required`) |
| 2.10 | `PATCH /brands/<id ของ Nothing>` body `{"isActive":false}` | 200, `data.isActive = false` |
| 2.11 | `PATCH /brands/999999` body `{"isActive":false}` | 404 `NOT_FOUND` |
| 2.12 | `DELETE /brands/<id ของแบรนด์ที่มีสินค้า>` | 409 `RELATION_CONFLICT` |
| 2.13 | `DELETE /brands/<id ของ Nothing>` | 204 |

---

## ข้อ 3: Brand List: Pagination + Filtering + Relation count (25 คะแนน)

ทำ `GET /brands` ใหม่ให้ใช้ `brandQuerySchema` (มีอยู่แล้ว) กับ `validate({ query })`

**Query parameters**

| param | กรองอย่างไร |
|---|---|
| `name` | ชื่อแบรนด์ **มีคำนี้อยู่** (contains) |
| `countryOfOrigin` | ประเทศ **มีคำนี้อยู่** (contains) |
| `isActive` | `true` / `false` เท่ากับค่านี้ |
| `page`, `limit` | offset pagination (default 1 และ 20) |

**กฎ:**
- ไม่ส่ง filter ไหน = ไม่กรอง field นั้น
- เรียงตาม `name` จาก A → Z
- ใช้ `skip` / `take` และนับจำนวนทั้งหมดด้วย `count` โดยใช้ **`where` ชุดเดียวกัน** ทั้งสองคำสั่ง รวมไว้ใน `prisma.$transaction([...])`
- แต่ละ item ใน `data` มี **เฉพาะ** `id`, `name`, `countryOfOrigin`, `isActive`, `productCount` (ใช้ `select` ไม่ใช่ `include`)
- ตอบด้วย `apiResponse(res, data, { page, limit, totalItems })`

ตัวอย่าง item ที่ต้องได้ (ค่าขึ้นกับข้อมูลในเครื่อง)
```json
{ "id": "1", "name": "Apple", "countryOfOrigin": "United States", "isActive": true, "productCount": 4 }
```

**Test cases**

| # | Request | Expected |
|---|---|---|
| 3.1 | `GET /brands` | 200, `pagination.page = 1`, `pagination.limit = 20`, ชื่อเรียง A→Z |
| 3.2 | `GET /brands?limit=4&page=2` | ได้ไม่เกิน 4 รายการ, `hasPrevPage = true` |
| 3.3 | `GET /brands?isActive=false` | ทุกรายการ `isActive = false` และ `pagination.total` = จำนวนที่ถูกกรองแล้ว (ไม่ใช่จำนวนทั้งตาราง) |
| 3.4 | `GET /brands?name=%20sam%20` | ชื่อที่มี "sam" (ช่องว่างหัวท้ายถูก trim) |
| 3.5 | `GET /brands?limit=2` | 400 (`limit` ต่ำสุด 4) |
| 3.6 | `GET /brands?isActive=yes` | 400 |
| 3.7 | `GET /brands?foo=1` | 400 (unknown key) |
| 3.8 | `GET /brands?page=0` | 400 |

---

## ข้อ 4: Relations: สินค้าของแบรนด์ (20 คะแนน)

สร้าง endpoint ใหม่ **`GET /brands/:id/products`**

**งาน:**
1. ใน `brand-schema.js` สร้าง `brandProductsQuerySchema` เป็น **strict object** ที่มี `status` (ข้อความ trim, 1–30 ตัวอักษร, ไม่บังคับ) และ pagination จาก `paginationFields`
2. validate ทั้ง `params` (`idParamsSchema`) และ `query` (`brandProductsQuerySchema`) ใน `validate(...)` **ครั้งเดียว**
3. ถ้าไม่มีแบรนด์ id นี้ → `AppError(404, 'No brand found with id <id>')` (แบรนด์ที่มีอยู่แต่ไม่มีสินค้า ต้องได้ 200 และ `data: []` ไม่ใช่ 404)
4. คืนสินค้าเฉพาะของแบรนด์นั้น กรอง `status` ถ้าส่งมา (เท่ากับค่านี้) เรียงตาม `id` จากน้อยไปมาก
5. แต่ละ item มีเฉพาะ `sku`, `name`, `price`, `color`, `stockQuantity`, `status`
6. ตอบแบบแบ่งหน้าด้วย `apiResponse` (total = จำนวนสินค้าของแบรนด์นั้นหลังกรอง)

**Test cases**

| # | Request | Expected |
|---|---|---|
| 4.1 | `GET /brands/1/products` | 200, ทุกสินค้าเป็นของ brand 1, มี `pagination` |
| 4.2 | `GET /brands/1/products?status=AVAILABLE&limit=4` | ได้ไม่เกิน 4 รายการ, ทุกรายการ `status = "AVAILABLE"` |
| 4.3 | `GET /brands/999999/products` | 404 `NOT_FOUND` |
| 4.4 | `GET /brands/<แบรนด์ที่ไม่มีสินค้า>/products` | 200, `data: []`, `total: 0` |
| 4.5 | `GET /brands/0/products` | 400 (path `params.id`) |
| 4.6 | `GET /brands/1/products?status=` | 400 (path `query.status`) |

---

## ข้อ 5: ขยาย Product Filtering + Sorting (15 คะแนน)

เพิ่ม query parameters ให้ `GET /products` (แก้ `productQuerySchema` และ `product-service.js`) โดย **ของเดิมต้องยังทำงานเหมือนเดิม** (brandId, name, color, minPrice/maxPrice และการสลับ min/max)

| param | Validation | การกรอง / เรียง |
|---|---|---|
| `category` | ข้อความ trim 1–50 ตัวอักษร | `category` เท่ากับค่านี้ |
| `inStock` | `true` / `false` เท่านั้น (ใช้ `booleanQuery`) | `true` → `stockQuantity > 0` · `false` → `stockQuantity = 0` |
| `sort` | ต้องเป็น `price_asc`, `price_desc`, `newest` เท่านั้น | `price_asc` ราคาน้อย→มาก · `price_desc` ราคามาก→น้อย · `newest` `releaseDate` ใหม่→เก่า · ถ้าราคา/วันเท่ากันให้เรียงด้วย `id` น้อย→มาก · ไม่ส่ง `sort` = เรียงตาม `id` เหมือนเดิม |

**Test cases**

| # | Request | Expected |
|---|---|---|
| 5.1 | `GET /products?inStock=true&sort=price_desc` | ราคาเรียงมาก→น้อย และไม่มีสินค้าที่ stock = 0 |
| 5.2 | `GET /products?category=Smartphone&inStock=false` | ทุกรายการ category = Smartphone และ stock = 0 (ได้ `[]` ก็ถือว่าถูกถ้าข้อมูลไม่มี) |
| 5.3 | `GET /products?minPrice=50000&maxPrice=1000&sort=price_asc` | ราคาอยู่ระหว่าง 1000–50000 เรียงน้อย→มาก |
| 5.4 | `GET /products?sort=cheap` | 400 (path `query.sort`) |
| 5.5 | `GET /products?inStock=1` | 400 |
| 5.6 | `GET /products?minPrice=100` | 400 (ของเดิม: ต้องส่งคู่) |

---

## ข้อ 6: Debug `hasNextPage` (10 คะแนน)

ทุก endpoint ที่แบ่งหน้าได้ `pagination.hasNextPage = false` **เสมอ** แม้ว่ายังมีหน้าถัดไป เช่น `GET /products?limit=4&page=1` ทั้งที่มีสินค้ามากกว่า 4 ชิ้น

**งาน:**
1. หาสาเหตุใน `routes/api-response.js` แล้วแก้
2. เขียนอธิบายสาเหตุสั้น ๆ (1–2 บรรทัด) เป็น comment ไว้เหนือบรรทัดที่แก้

**เกณฑ์:** หน้าสุดท้ายได้ `false`, หน้าก่อนหน้าสุดท้ายได้ `true` ทั้งของ `/products` และ `/brands`

---

## ข้อ 7: PATCH Product + Relation conflict (5 คะแนน)

เพิ่ม `PATCH /products/:id` ที่ใช้ `productUpdateSchema` (มีอยู่แล้วแต่ยังไม่ถูกใช้) และตอบด้วย `apiResponse`

| # | Request | Expected |
|---|---|---|
| 7.1 | `PATCH /products/1` body `{"stockQuantity": 15}` | 200, `data.stockQuantity = 15` |
| 7.2 | `PATCH /products/1` body `{"brandId": 999999}` | 409 `RELATION_CONFLICT` |
| 7.3 | `PATCH /products/999999` body `{"stockQuantity": 1}` | 404 `NOT_FOUND` |
| 7.4 | `PATCH /products/1` body `{"price": 199.5}` | 400 (`priceSchema` รับเป็น **string** เช่น `"199.50"`) |

---

## เกณฑ์ให้คะแนนรวม

| ข้อ | เรื่อง | คะแนน |
|---|---|---|
| 1 | แก้ import ใน template | 5 |
| 2 | Brand CRUD + validation + AppError + relation count | 20 |
| 3 | Brand list: filter + pagination + `$transaction` + `select` | 25 |
| 4 | `GET /brands/:id/products` (relation + pagination + 404) | 20 |
| 5 | Product: category / inStock / sort | 15 |
| 6 | Debug `hasNextPage` | 10 |
| 7 | `PATCH /products/:id` + P2003 / P2025 | 5 |
| **รวม** | | **100** |

**หักคะแนน**
- ใช้ `req.body` / `req.params` / `req.query` ดิบใน handler แทน `res.locals.input`: −2 ต่อจุด
- เขียน `try/catch` แล้วตอบ error เองใน route แทนการส่งให้ `errorHandler`: −2 ต่อจุด
- status code หรือ `error.code` ไม่ตรงตาราง test case: ไม่ได้คะแนน case นั้น
- server start ไม่ได้: ข้อที่ทดสอบไม่ได้ไม่ได้คะแนน

---

## ภาคผนวก: คำสั่งทดสอบ (curl)

```bash
# ข้อ 2
curl -i localhost:3000/brands/1
curl -i localhost:3000/brands/999999
curl -i -X POST localhost:3000/brands -H "Content-Type: application/json" \
     -d '{"name":"Nothing","countryOfOrigin":"United Kingdom","website":"https://nothing.tech"}'
curl -i -X POST localhost:3000/brands -H "Content-Type: text/plain" -d 'hello'
curl -i -X PATCH localhost:3000/brands/999999 -H "Content-Type: application/json" -d '{"isActive":false}'
curl -i -X DELETE localhost:3000/brands/1

# ข้อ 3
curl -s "localhost:3000/brands?limit=4&page=2"
curl -s "localhost:3000/brands?isActive=false"
curl -s "localhost:3000/brands?limit=2"

# ข้อ 4
curl -s "localhost:3000/brands/1/products?status=AVAILABLE&limit=4"
curl -i "localhost:3000/brands/999999/products"

# ข้อ 5
curl -s "localhost:3000/products?inStock=true&sort=price_desc"
curl -s "localhost:3000/products?sort=cheap"

# ข้อ 6
curl -s "localhost:3000/products?limit=4&page=1"

# ข้อ 7
curl -i -X PATCH localhost:3000/products/1 -H "Content-Type: application/json" -d '{"brandId":999999}'
```

> ข้อ 2.12 และ 2.13 ลบข้อมูลจริง ให้ใช้กับแบรนด์ที่สร้างขึ้นเองในข้อ 2.4 หรือสำรอง database ก่อน
