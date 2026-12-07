# INT161 ข้อสอบภาคปฏิบัติปลายภาค (ข้อสอบจำลอง)

**ระบบ:** Hotel Booking API
**Template:** `final-exam-for-<รหัสนักศึกษา>` (Express 5, Prisma 7 + `@prisma/adapter-mariadb`, MySQL/MariaDB, Zod 4, http-status)
**หัวข้อ:** Prisma (Pagination, Data Filtering, Relations) · Input Validation · Exception Handler
**คะแนนเต็ม:** 100 คะแนน · **เวลาที่แนะนำ:** 120 นาที (ปรับตามเวลาสอบจริง)

> ข้อสอบชุดนี้แต่งขึ้นเพื่อฝึก โดยใช้ template ชุดเดียวกับที่จะใช้สอบจริง ฐานข้อมูลและโจทย์เป็น **ข้อมูลสมมติ** ไม่ใช่ข้อสอบจริงของรายวิชา
> ผลลัพธ์ในตาราง test case ทุกข้อได้มาจากการรันเฉลยกับ database ในภาคผนวก A จริง

---

## 0. เตรียมเครื่อง

1. สร้างฐานข้อมูลด้วย SQL ใน **ภาคผนวก A** (หรือไฟล์ `hotel_booking.sql`) → ได้ database `hotel_booking` ที่มีตาราง `countries` 6 แถว และ `hotels` 22 แถว
2. `npm install`
3. ใส่ `DATABASE_URL` ใน `.env` (ใช้กับ Prisma CLI) เช่น `mysql://<user>:<password>@localhost:3306/hotel_booking`
4. ตั้งค่า `src/configs/prisma-client.js` (ใช้ตอนรันจริง) ให้ host / user / password / database ตรงกับเครื่อง โดยใส่ `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` ใน `.env` หรือแก้ค่า default ในไฟล์
5. `npx prisma db pull` → model `countries` และ `hotels` จะถูกเขียนลง `prisma/schema.prisma`
6. ทำ **ข้อ 1** (แก้ model) แล้ว `npx prisma generate`
7. รัน `node src/app-for-<รหัสนักศึกษา>.js` → ต้องเห็น `Final Exam API for ... listening on port 3000`

> `prisma-client.js` import ไฟล์ `client.ts` ตรง ๆ จึงต้องใช้ Node.js ที่รัน TypeScript ได้เอง (22.18+ หรือ 23.6+)
> ทุก endpoint ขึ้นต้นด้วย **`/api`**

---

## สิ่งที่ Template มีให้ (อ่านก่อนเริ่ม)

| ไฟล์ | มีอะไร |
|---|---|
| `app-for-<id>.js` | สร้าง `app`, `express.json()`, json replacer ของ BigInt, logger · **ยังไม่ได้ mount route และยังไม่ได้ใช้ `errorHandler`** (comment ในไฟล์เขียน `appForId.use(...)` แต่ตัวแปรจริงชื่อ `app`) |
| `middlewares/validate.js` | `validate({ body, params, query })` ไม่ผ่าน → **400** · ผ่าน → `res.locals.input` · `requireJson` → **415** |
| `middlewares/error-handler.js` | `AppError(statusCode, message)` · `errorHandler` แปลง `P2002 → 409 UNIQUE_CONFLICT`, `P2003 → 409 RELATION_CONFLICT`, `P2025 → 404 NOT_FOUND` |
| `routes/api-response.js` | `apiResponse(res, data, pagination?, status?)` · object pagination ที่ส่งเข้าไปต้องมี key **`page`, `size`, `totalItems`** |
| `schemas/common-schema.js` | `idSchema`, `idParamsSchema`, `text(max, min)`, **`capitalText`** (A–Z 3 ตัว), `priceSchema` (รับ **string** เช่น `"1500.00"`), `dateSchema`, `paginationFields` (`page` ≥ 1, `limit` **1–50**, default 1/10), `booleanQuery`, `nonEmptyPatch` |
| `schemas/sample-zod-schema.js` | ตัวอย่าง schema ของ product (ใช้เป็นแบบได้ รวมถึง refine/transform ของ minPrice/maxPrice) |
| `routes/sample-route.js`, `services/example-service.js` | โครงว่าง ให้ copy ไปเป็นไฟล์ของตัวเอง |

### รูปแบบ Response ที่ต้องได้

```jsonc
// สำเร็จ (ตัวเดียว)
{ "success": true, "data": { } }

// สำเร็จแบบแบ่งหน้า
{ "success": true, "data": [ ],
  "pagination": { "page": 1, "size": 10, "total": 22, "totalPages": 3, "hasNextPage": true, "hasPrevPage": false },
  "timestamp": "..." }

// Validation ไม่ผ่าน (400)
{ "success": false, "code": "VALIDATION_FAILED", "errors": [ { "field": "params.id", "message": "..." } ] }

// Error อื่น
{ "success": false, "error": { "code": "NOT_FOUND", "message": "..." }, "timestamp": "..." }
```

> ค่า `Decimal` (ราคา) ถูกส่งออกเป็น **string** และตัดศูนย์ท้ายทิ้ง เช่น `4200.00` → `"4200"`, `2650.50` → `"2650.5"` · ค่า `BigInt` (id) เป็น string เช่น `"1"`

### โครงสร้างข้อมูล

```
countries (1) ──────< (many) hotels
  id, code (CHAR(3) unique),        id, hotel_code (unique), name, city,
  name, region, is_active           country_id (FK), star_rating, price_per_night DECIMAL(10,2),
                                    total_rooms (default 0), opened_date (NULL ได้), is_active (default true)
```

---

## ข้อ 1: Data Model + โครง App (10 คะแนน)

1. หลัง `db pull` ให้แก้ `schema.prisma` ให้ **field ใน Prisma เป็น camelCase** โดยชื่อคอลัมน์ใน DB เหมือนเดิม (ใช้ `@map`)

   | model | field ที่ต้องได้ |
   |---|---|
   | `countries` | `id`, `code`, `name`, `region`, `isActive`, `hotels` (relation) |
   | `hotels` | `id`, `hotelCode`, `name`, `city`, `countryId`, `starRating`, `pricePerNight`, `totalRooms`, `openedDate`, `isActive`, `country` (relation) |

   > `db pull` อาจตั้งชื่อ relation field ใน `hotels` ว่า `countries` ให้เปลี่ยนเป็น `country` · ชื่อ model คงเป็น `countries` และ `hotels`
2. รัน `npx prisma generate`
3. ใน `app-for-<id>.js` mount route `/api/hotels` และ `/api/countries` แล้วใช้ `errorHandler` **หลัง** route ทั้งหมด

**เกณฑ์:** server start ได้ และ response ของข้อ 2.1 ใช้ key แบบ camelCase ตรงตามตัวอย่าง

---

## ข้อ 2: Hotel Detail + Delete (15 คะแนน)

| Endpoint | Validation | ผลเมื่อสำเร็จ |
|---|---|---|
| `GET /api/hotels/:id` | `params: idParamsSchema` | 200 · ทุก field ของ hotel + `country: { code, name }` (ใช้ `include` + `select` ซ้อน) |
| `DELETE /api/hotels/:id` | `params: idParamsSchema` | 204 ไม่มี body |

**กฎ:**
- อ่านค่าจาก `res.locals.input` เท่านั้น
- ไม่พบ hotel ใน GET → service ต้อง `throw new AppError(404, 'Hotel <id> not found')`
- DELETE id ที่ไม่มี → ปล่อยให้ Prisma error ไปถึง `errorHandler` (ห้าม `try/catch` ตอบเองใน route)

**Test cases**

| # | Request | Expected |
|---|---|---|
| 2.1 | `GET /api/hotels/3` | 200 ตามตัวอย่างด้านล่าง |
| 2.2 | `GET /api/hotels/999` | 404 · `error.code = "NOT_FOUND"` · `message = "Hotel 999 not found"` |
| 2.3 | `GET /api/hotels/abc` | 400 · `errors[0].field = "params.id"` |
| 2.4 | `GET /api/hotels/0` | 400 · `field = "params.id"` |
| 2.5 | `DELETE /api/hotels/23` (hotel ที่สร้างในข้อ 3.1) | 204 |
| 2.6 | `DELETE /api/hotels/23` อีกครั้ง | 404 `NOT_FOUND` |

ผลของ 2.1:
```json
{
  "success": true,
  "data": {
    "id": "3", "hotelCode": "TH-BKK-003", "name": "Sukhumvit Sky Suites", "city": "Bangkok",
    "countryId": "1", "starRating": 4, "pricePerNight": "2650.5", "totalRooms": 180,
    "openedDate": "2021-11-20T00:00:00.000Z", "isActive": true,
    "country": { "code": "THA", "name": "Thailand" }
  }
}
```

---

## ข้อ 3: Create + Update Hotel (20 คะแนน)

สร้าง `hotelCreateSchema` (strict object) ใน `schemas/` ของตัวเอง

| field | กฎ |
|---|---|
| `hotelCode` | บังคับ · trim · รูปแบบ `XX-XXX-999` (อักษรใหญ่ 2 ตัว - อักษรใหญ่ 3 ตัว - ตัวเลข 3 หลัก) เช่น `TH-BKK-001` · ข้อความ error: `hotelCode must look like TH-BKK-001` |
| `name` | บังคับ · 1–150 ตัวอักษร (trim) |
| `city` | บังคับ · 1–100 ตัวอักษร (trim) |
| `countryId` | บังคับ · ใช้ `idSchema` |
| `starRating` | บังคับ · **JSON number** จำนวนเต็ม 1–5 |
| `pricePerNight` | บังคับ · ใช้ `priceSchema` (ส่งเป็น string) |
| `totalRooms` | ไม่บังคับ · จำนวนเต็ม ≥ 0 (ไม่ส่ง = ใช้ default ของ DB) |
| `openedDate` | ไม่บังคับ · ใช้ `dateSchema` · ส่ง `null` ได้ |
| `isActive` | ไม่บังคับ · boolean |

| Endpoint | Middleware | ผลเมื่อสำเร็จ |
|---|---|---|
| `POST /api/hotels` | `requireJson` + `validate({ body })` | **201** · data = hotel ที่สร้าง |
| `PUT /api/hotels/:id` | `requireJson` + `validate({ params, body })` (body ใช้ schema เดียวกับ POST ต้องส่งครบ) | 200 · data = hotel หลังแก้ |

**Test cases** (ทำตามลำดับบน database ที่เพิ่ง import)

| # | Request | Expected |
|---|---|---|
| 3.1 | `POST` `{"hotelCode":"TH-BKK-006","name":"Siam Square Loft","city":"Bangkok","countryId":1,"starRating":4,"pricePerNight":"2890.00","openedDate":"2025-02-01"}` | 201 · `id = "23"`, `pricePerNight = "2890"`, `totalRooms = 0`, `isActive = true` |
| 3.2 | `POST` hotelCode `TH-BKK-006` ซ้ำ (field อื่นถูกต้อง) | 409 `UNIQUE_CONFLICT` |
| 3.3 | `POST` `countryId: 999` (field อื่นถูกต้อง) | 409 `RELATION_CONFLICT` |
| 3.4 | `POST` `{"hotelCode":"th-bkk-8","name":"X","city":"Bangkok","countryId":1,"starRating":6,"pricePerNight":1000}` | 400 · `errors` มี 3 รายการ: `body.hotelCode`, `body.starRating`, `body.pricePerNight` |
| 3.5 | `POST` body ถูกต้องแต่มี `"rating":5` เกินมา | 400 · `field = "body"`, message `Unrecognized key: "rating"` |
| 3.6 | `POST` ด้วย `Content-Type: text/plain` | 415 `UNSUPPORTED_MEDIA_TYPE` |
| 3.7 | `PUT /api/hotels/23` `{"hotelCode":"TH-BKK-006","name":"Siam Square Loft","city":"Bangkok","countryId":1,"starRating":5,"pricePerNight":"3190.50","isActive":false}` | 200 · `starRating = 5`, `pricePerNight = "3190.5"`, `isActive = false` |
| 3.8 | `PUT /api/hotels/999` body ครบและถูกต้อง | 404 `NOT_FOUND` |
| 3.9 | `PUT /api/hotels/23` `{"name":"only name"}` | 400 (ขาด field บังคับ) |

---

## ข้อ 4: Hotel List: Filtering + Sorting + Pagination (25 คะแนน)

`GET /api/hotels` ใช้ `hotelQuerySchema` (strict object) กับ `validate({ query })`

| query param | Validation | การกรอง / เรียง |
|---|---|---|
| `countryCode` | `capitalText` | hotel ของประเทศที่ `code` ตรงนี้ (**กรองผ่าน relation** `country`) |
| `city` | `text(100)` | `city` contains |
| `minStar` | `"1"`–`"5"` เท่านั้น → number | `starRating` ≥ ค่านี้ |
| `minPrice`, `maxPrice` | `priceSchema` · ต้องส่ง **ทั้งคู่หรือไม่ส่งเลย** · ถ้า min > max ให้สลับ (แบบ `sample-zod-schema.js`) | `pricePerNight` อยู่ในช่วง (รวมขอบ) |
| `isActive` | `booleanQuery` | เท่ากับค่านี้ |
| `sort` | `price_asc` / `price_desc` / `star_desc` | ราคาน้อย→มาก / มาก→น้อย / ดาวมาก→น้อย · **ค่าเท่ากันเรียง `id` น้อย→มาก** · ไม่ส่ง = เรียง `id` น้อย→มาก |
| `page`, `limit` | `paginationFields` | offset pagination |

**กฎ:**
- `findMany` และ `count` ใช้ `where` ชุดเดียวกัน ใน `prisma.$transaction([...])`
- แต่ละ item มีเฉพาะ `id`, `hotelCode`, `name`, `city`, `starRating`, `pricePerNight`, `isActive`, `country` โดย **`country` เป็น string ของรหัสประเทศ** เช่น `"THA"` (ใช้ `select` แล้วแปลงก่อนส่ง)
- ตอบด้วย `apiResponse` แบบแบ่งหน้า (`pagination.size` = limit)

ตัวอย่าง item:
```json
{ "id": "1", "hotelCode": "TH-BKK-001", "name": "Chao Phraya Riverside", "city": "Bangkok",
  "starRating": 5, "pricePerNight": "4200", "isActive": true, "country": "THA" }
```

**Test cases**

| # | Request | Expected |
|---|---|---|
| 4.1 | `GET /api/hotels` | 200 · id 1–10 · `total = 22`, `size = 10`, `totalPages = 3` |
| 4.2 | `GET /api/hotels?countryCode=THA&limit=50` | `total = 9` · id 1, 2, 3, 4, 5, 6, 7, 20, 21 |
| 4.3 | `GET /api/hotels?countryCode=tha` | 400 · `field = "query.countryCode"` |
| 4.4 | `GET /api/hotels?city=to&sort=price_desc` | `total = 5` · id 22, 11, 8, 12, 9 (Tokyo **และ Kyoto**) |
| 4.5 | `GET /api/hotels?minStar=4&isActive=true&sort=star_desc&limit=5` | `total = 11`, `totalPages = 3` · id 1, 6, 11, 15, 18 |
| 4.6 | `GET /api/hotels?minPrice=5000&maxPrice=1000&sort=price_asc` | (สลับเป็น 1000–5000) `total = 11` · หน้าแรก id 4, 21, 20, 12, 5, 10, 3, 13, 17, 1 |
| 4.7 | `GET /api/hotels?countryCode=JPN&isActive=false` | `total = 1` · id 12 |
| 4.8 | `GET /api/hotels?city=%20bang%20` | `total = 5` (trim แล้วเหลือ `bang`) |
| 4.9 | `GET /api/hotels?minPrice=1000` | 400 · `field = "query.minPrice"` |
| 4.10 | `GET /api/hotels?minStar=6` | 400 |
| 4.11 | `GET /api/hotels?limit=51` | 400 · `field = "query.limit"` |
| 4.12 | `GET /api/hotels?sort=cheap` | 400 · `field = "query.sort"` |
| 4.13 | `GET /api/hotels?country=THA` | 400 · `Unrecognized key: "country"` |
| 4.14 | `GET /api/hotels?page=9` | 200 · `data = []`, `total = 22` |

---

## ข้อ 5: Countries + Relations (20 คะแนน)

### 5A. `GET /api/countries`

| query param | Validation | การกรอง |
|---|---|---|
| `region` | `text(50)` | `region` เท่ากับค่านี้ |
| `isActive` | `booleanQuery` | เท่ากับค่านี้ |
| `page`, `limit` | `paginationFields` | |

- เรียงตาม `code` A→Z
- แต่ละ item: `id`, `code`, `name`, `region`, `isActive`, **`hotelCount`** (นับจาก relation ด้วย `_count` ใน query เดียวกัน · response ห้ามมี key `_count`)

### 5B. `GET /api/countries/:code/hotels`

- `params`: `code` ต้องผ่าน `capitalText` · `query`: `isActive` (`booleanQuery`, ไม่บังคับ) + `paginationFields` · validate ทั้งสองส่วนใน `validate(...)` ครั้งเดียว
- ไม่มีประเทศนี้ → `AppError(404, 'Country <code> not found')`
- ประเทศที่มีอยู่แต่ไม่มี hotel → 200, `data: []`
- เรียงตาม `pricePerNight` น้อย→มาก (ราคาเท่ากันเรียง `id`)
- แต่ละ item: `id`, `hotelCode`, `name`, `city`, `starRating`, `pricePerNight`

**Test cases**

| # | Request | Expected |
|---|---|---|
| 5.1 | `GET /api/countries` | `total = 6` · ลำดับ FRA, ITA, JPN, KOR, SGP, THA · `hotelCount` = 3, 1, 6, 3, 0, 9 |
| 5.2 | `GET /api/countries?region=Europe` | `total = 2` · FRA, ITA |
| 5.3 | `GET /api/countries?isActive=false` | `total = 1` · ITA |
| 5.4 | `GET /api/countries?region=Asia&limit=2&page=2` | SGP, THA · `total = 4`, `hasPrevPage = true` |
| 5.5 | `GET /api/countries/JPN/hotels?limit=3` | id 9, 12, 10 · `total = 6`, `totalPages = 2` |
| 5.6 | `GET /api/countries/JPN/hotels?isActive=true` | id 9, 10, 8, 11, 22 · `total = 5` |
| 5.7 | `GET /api/countries/SGP/hotels` | 200 · `data = []`, `total = 0` |
| 5.8 | `GET /api/countries/USA/hotels` | 404 · `message = "Country USA not found"` |
| 5.9 | `GET /api/countries/jpn/hotels` | 400 · `field = "params.code"` |

---

## ข้อ 6: Debug `hasNextPage` (5 คะแนน)

`pagination.hasNextPage` ที่ template คืนมาไม่ถูกต้อง หาสาเหตุใน `routes/api-response.js` แล้วแก้ พร้อมเขียน comment 1 บรรทัดอธิบายสาเหตุ

| # | Request | Expected |
|---|---|---|
| 6.1 | `GET /api/hotels?limit=5&page=1` | `totalPages = 5`, `hasNextPage = true` |
| 6.2 | `GET /api/hotels?limit=5&page=4` | `hasNextPage = true`, `hasPrevPage = true` |
| 6.3 | `GET /api/hotels?limit=5&page=5` | id 21, 22 · `hasNextPage = false` |

---

## ข้อ 7: Exception Handler (5 คะแนน)

ตอนนี้ ถ้า client ส่ง JSON พัง (เช่น `{"hotelCode": "TH-BKK-010",}`) จะได้ status 400 แต่ `error.code` เป็น `"INTERNAL_SERVER_ERROR"` และถ้าเรียก path ที่ไม่มี จะได้หน้า HTML ของ Express

**งาน:**
1. แก้ `errorHandler` ให้ JSON ที่ parse ไม่ได้ ตอบ **400** และ `error.code = "MALFORMED_JSON"` (ใบ้: error จาก `express.json()` มี property `type`)
2. path ที่ไม่มี route ให้ตอบเป็น JSON รูปแบบเดียวกับ error อื่น ด้วย `AppError(404, ...)`

| # | Request | Expected |
|---|---|---|
| 7.1 | `POST /api/hotels` body `{"hotelCode": "TH-BKK-010",}` | 400 · `error.code = "MALFORMED_JSON"` |
| 7.2 | `GET /api/unknown` | 404 · `error.code = "NOT_FOUND"` (JSON ไม่ใช่ HTML) |

---

## เกณฑ์ให้คะแนน

| ข้อ | เรื่อง | คะแนน |
|---|---|---|
| 1 | Data model (`@map`, relation name) + mount route + errorHandler | 10 |
| 2 | GET by id (`include`) + DELETE + AppError | 15 |
| 3 | POST / PUT + validation + 409 / 415 | 20 |
| 4 | Hotel list: relation filter, filters, sort, pagination | 25 |
| 5 | Countries: `_count`, `/:code/hotels`, 404 | 20 |
| 6 | Debug `hasNextPage` | 5 |
| 7 | Exception handler (malformed JSON, unknown route) | 5 |
| **รวม** | | **100** |

**หักคะแนน**
- ใช้ `req.body` / `req.params` / `req.query` ดิบใน handler แทน `res.locals.input`: −2 ต่อจุด
- `try/catch` แล้วตอบ error เองใน route แทนการส่งให้ `errorHandler`: −2 ต่อจุด
- status, `error.code`, จำนวนรายการ หรือลำดับไม่ตรงตาราง: ไม่ได้คะแนน case นั้น

---

## ภาคผนวก A: SQL สร้างฐานข้อมูล

```sql
DROP DATABASE IF EXISTS hotel_booking;
CREATE DATABASE hotel_booking CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hotel_booking;

CREATE TABLE countries (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  code       CHAR(3)      NOT NULL,
  name       VARCHAR(100) NOT NULL,
  region     VARCHAR(50)  NOT NULL,
  is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_countries_code (code)
);

CREATE TABLE hotels (
  id               BIGINT        NOT NULL AUTO_INCREMENT,
  hotel_code       VARCHAR(20)   NOT NULL,
  name             VARCHAR(150)  NOT NULL,
  city             VARCHAR(100)  NOT NULL,
  country_id       BIGINT        NOT NULL,
  star_rating      INT           NOT NULL,
  price_per_night  DECIMAL(10,2) NOT NULL,
  total_rooms      INT           NOT NULL DEFAULT 0,
  opened_date      DATE          NULL,
  is_active        BOOLEAN       NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hotels_code (hotel_code),
  KEY idx_hotels_country_id (country_id),
  CONSTRAINT fk_hotels_country FOREIGN KEY (country_id) REFERENCES countries (id)
);

INSERT INTO countries (id, code, name, region, is_active) VALUES
 (1, 'THA', 'Thailand',    'Asia',   TRUE),
 (2, 'JPN', 'Japan',       'Asia',   TRUE),
 (3, 'KOR', 'South Korea', 'Asia',   TRUE),
 (4, 'FRA', 'France',      'Europe', TRUE),
 (5, 'ITA', 'Italy',       'Europe', FALSE),
 (6, 'SGP', 'Singapore',   'Asia',   TRUE);

INSERT INTO hotels (id, hotel_code, name, city, country_id, star_rating, price_per_night, total_rooms, opened_date, is_active) VALUES
 ( 1, 'TH-BKK-001', 'Chao Phraya Riverside',   'Bangkok',    1, 5, 4200.00, 220, '2015-06-01', TRUE),
 ( 2, 'TH-BKK-002', 'Silom Budget Inn',        'Bangkok',    1, 2,  890.00,  40, '2019-02-15', TRUE),
 ( 3, 'TH-BKK-003', 'Sukhumvit Sky Suites',    'Bangkok',    1, 4, 2650.50, 180, '2021-11-20', TRUE),
 ( 4, 'TH-CNX-001', 'Old City Lanna House',    'Chiang Mai', 1, 3, 1250.00,  35, '2012-03-10', TRUE),
 ( 5, 'TH-CNX-002', 'Doi Suthep Retreat',      'Chiang Mai', 1, 4, 2100.00,  60, NULL,         FALSE),
 ( 6, 'TH-HKT-001', 'Patong Beach Resort',     'Phuket',     1, 5, 5800.00, 300, '2010-12-01', TRUE),
 ( 7, 'TH-HKT-002', 'Kata Hill Hostel',        'Phuket',     1, 1,  450.00,  20, '2023-07-07', TRUE),
 ( 8, 'JP-TYO-001', 'Shinjuku Tower Hotel',    'Tokyo',      2, 4, 5200.00, 410, '2008-04-01', TRUE),
 ( 9, 'JP-TYO-002', 'Asakusa Capsule Stay',    'Tokyo',      2, 2,  980.00, 120, '2018-09-12', TRUE),
 (10, 'JP-OSA-001', 'Namba Central Hotel',     'Osaka',      2, 3, 2300.00, 150, '2016-01-25', TRUE),
 (11, 'JP-KYO-001', 'Gion Garden Ryokan',      'Kyoto',      2, 5, 9500.00,  28, '2001-10-10', TRUE),
 (12, 'JP-KYO-002', 'Kyoto Station Lodge',     'Kyoto',      2, 3, 1990.00,  90, NULL,         FALSE),
 (13, 'KR-SEL-001', 'Myeongdong Plaza',        'Seoul',      3, 4, 3100.00, 260, '2014-05-05', TRUE),
 (14, 'KR-SEL-002', 'Hongdae Guesthouse',      'Seoul',      3, 2,  750.00,  18, '2022-08-30', TRUE),
 (15, 'KR-PUS-001', 'Haeundae Ocean View',     'Busan',      3, 5, 4800.00, 200, '2017-07-17', TRUE),
 (16, 'FR-PAR-001', 'Rive Gauche Boutique',    'Paris',      4, 4, 7400.00,  45, '2011-02-14', TRUE),
 (17, 'FR-PAR-002', 'Montmartre Petit Hotel',  'Paris',      4, 3, 3950.00,  30, '2005-06-21', TRUE),
 (18, 'FR-NCE-001', 'Promenade Azur',          'Nice',       4, 5, 8800.00, 140, '2019-05-01', TRUE),
 (19, 'IT-ROM-001', 'Colosseo Vista',          'Rome',       5, 4, 6100.00,  75, '2013-09-09', TRUE),
 (20, 'TH-BKK-004', 'Ratchada Night Hotel',    'Bangkok',    1, 3, 1500.00,  95, '2020-01-01', TRUE),
 (21, 'TH-BKK-005', 'Bangna Airport Transit',  'Bangkok',    1, 3, 1380.00, 110, '2024-03-15', TRUE),
 (22, 'JP-TYO-003', 'Ginza Executive',         'Tokyo',      2, 5, 12500.00, 85, '2020-10-01', TRUE);

ALTER TABLE countries AUTO_INCREMENT = 7;
ALTER TABLE hotels AUTO_INCREMENT = 23;
```

> ข้อ 2.5, 2.6 และข้อ 3 แก้ข้อมูลจริง ถ้าจะทดสอบรอบใหม่ให้รัน SQL นี้ซ้ำเพื่อรีเซ็ต (id ถัดไปจะกลับมาเป็น 23)

---

## ภาคผนวก B: คำสั่งทดสอบ (curl)

```bash
B=localhost:3000/api
J='Content-Type: application/json'

# ข้อ 2
curl -s $B/hotels/3
curl -s $B/hotels/999
curl -s $B/hotels/abc

# ข้อ 3
curl -s -X POST $B/hotels -H "$J" -d '{"hotelCode":"TH-BKK-006","name":"Siam Square Loft","city":"Bangkok","countryId":1,"starRating":4,"pricePerNight":"2890.00","openedDate":"2025-02-01"}'
curl -s -X POST $B/hotels -H "$J" -d '{"hotelCode":"TH-BKK-007","name":"Ghost","city":"Nowhere","countryId":999,"starRating":3,"pricePerNight":"1000"}'
curl -s -X POST $B/hotels -H "$J" -d '{"hotelCode":"th-bkk-8","name":"X","city":"Bangkok","countryId":1,"starRating":6,"pricePerNight":1000}'
curl -s -X POST $B/hotels -H 'Content-Type: text/plain' -d 'hello'
curl -s -X PUT $B/hotels/23 -H "$J" -d '{"hotelCode":"TH-BKK-006","name":"Siam Square Loft","city":"Bangkok","countryId":1,"starRating":5,"pricePerNight":"3190.50","isActive":false}'
curl -i -X DELETE $B/hotels/23

# ข้อ 4
curl -s "$B/hotels?countryCode=THA&limit=50"
curl -s "$B/hotels?city=to&sort=price_desc"
curl -s "$B/hotels?minStar=4&isActive=true&sort=star_desc&limit=5"
curl -s "$B/hotels?minPrice=5000&maxPrice=1000&sort=price_asc"

# ข้อ 5
curl -s "$B/countries"
curl -s "$B/countries?region=Asia&limit=2&page=2"
curl -s "$B/countries/JPN/hotels?limit=3"
curl -s "$B/countries/SGP/hotels"
curl -s "$B/countries/USA/hotels"

# ข้อ 6
curl -s "$B/hotels?limit=5&page=5"

# ข้อ 7
curl -s -X POST $B/hotels -H "$J" -d '{"hotelCode": "TH-BKK-010",}'
curl -s $B/unknown
```
