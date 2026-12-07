// src/schemas/hotels-schema.js
import {z} from 'zod';
import {
    idSchema,
    text,
    priceSchema,
    dateSchema,
    paginationFields,
    booleanQuery, capitalText,
} from './common-schema.js';

const nonNegativeInt = z.number()
    .int()
    .min(0)
    .max(2_147_483_647);

export const hotelCreateSchema = z.strictObject({
  hotelCode: z
    .string()
    .trim()
    .regex(
      /^[A-Z]{2}-[A-Z]{3}-[0-9]{3}$/,
      "hotelCode must look like TH-BKK-001"
    ),
  name: text(150),
  city: text(100),
  countryId: idSchema,
  starRating: z.number().int().min(1).max(5),
  pricePerNight: priceSchema,
  //optional
  totalRooms: nonNegativeInt.optional(),
  openedDate: dateSchema.nullable().optional(),
  isActive: z.boolean().optional(),
})

// GET /api/hotels
export const hotelQuerySchema = z
  .strictObject({
    countryCode: capitalText.optional(),
    city: text(100).optional(),
    minStar: z.enum(["1", "2", "3", "4", "5"]).transform(Number).optional(),
    isActive: booleanQuery.optional(),
    sort: z.enum(["price_asc", "price_desc", "star_desc"]).optional(),
    minPrice: priceSchema.optional(),
    maxPrice: priceSchema.optional(),
    ...paginationFields
  })
  .refine(
    (query) =>
      (query.minPrice !== undefined) === (query.maxPrice !== undefined),
    {
      message: "Provide both minPrice and maxPrice, or neither",
      path: ["minPrice"]
    }
  )
  .transform((query) => {
    const { minPrice, maxPrice } = query

    // ไม่ได้กรองราคา
    if (minPrice === undefined || maxPrice === undefined) {
      return query
    }

    // ราคาแต่ละค่าได้ผ่าน validation แล้ว
    if (minPrice > maxPrice) {
      return {
        ...query,
        minPrice: maxPrice,
        maxPrice: minPrice
      }
    }
    return query
  })