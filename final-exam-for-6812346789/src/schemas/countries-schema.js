// src/schemas/countries-schema.js
import { z } from "zod"
import {
  text,
  paginationFields,
  booleanQuery,
  capitalText
} from "./common-schema.js"

// PUT /api/countries/:id (ต้องส่งครบ ยกเว้น isActive)
export const countryUpdateSchema = z.strictObject({
  code: capitalText,
  name: text(100),
  region: text(50),
  isActive: z.boolean().optional()
})

// GET /api/countries
export const countryQuerySchema = z.strictObject({
  region: text(50).optional(),
  isActive: booleanQuery.optional(),
  ...paginationFields
})

// GET /api/countries/:code/hotels
export const countryCodeParamsSchema = z.strictObject({
  code: capitalText
})

export const countryHotelsQuerySchema = z.strictObject({
  isActive: booleanQuery.optional(),
  ...paginationFields
})
