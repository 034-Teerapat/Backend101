// src/schemas/brand-schema.js
import { z } from 'zod';
import {
    text,
    paginationFields,
    booleanQuery,
    nonEmptyPatch,
} from './common-schema.js';
import status from 'http-status';

export const brandCreateSchema = z.strictObject({
    name: text(100),
    countryOfOrigin: text(100),

    website: z.string()
        .trim()
        .max(255)
        .pipe(z.url({ protocol: /^https?$/ }))
        .nullable()
        .optional(),

    // ปล่อยให้ Prisma/DB ใช้ default true ตอน create
    isActive: z.boolean().optional(),
});

export const brandProductsQuerySchema = z.strictObject({
  status: text(30).optional(),
  ...paginationFields,
})

export const brandUpdateSchema = nonEmptyPatch(brandCreateSchema);

// Filtering 3 fields
export const brandQuerySchema = z.strictObject({
    name: text(100).optional(),
    countryOfOrigin: text(100).optional(),
    isActive: booleanQuery.optional(),
    ...paginationFields,
});