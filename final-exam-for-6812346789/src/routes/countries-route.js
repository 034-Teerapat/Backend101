import express from "express"
import { validate, requireJson } from "../middlewares/validate.js"
import { idParamsSchema } from "../schemas/common-schema.js"
import * as service from "../services/countries-service.js"
import {
  countryUpdateSchema,
  countryQuerySchema,
  countryCodeParamsSchema,
  countryHotelsQuerySchema
} from "../schemas/countries-schema.js"
import { apiResponse } from "./api-response.js"

const router = express.Router()

router.get("/", validate({ query: countryQuerySchema }), async (req, res) => {
  const [objects, totalItems] = await service.getAllObjects(res.locals.input.query)
  const { page, limit: size } = res.locals.input.query
  apiResponse(res, objects, { page, size, totalItems })
})

router.get(
  "/:code/hotels",
  validate({
    params: countryCodeParamsSchema,
    query: countryHotelsQuerySchema
  }),
  async (req, res) => {
    const { code } = res.locals.input.params
    const query = res.locals.input.query
    const [hotels, totalItems] = await service.getHotelsByCode(code, query)
    apiResponse(res, hotels, {
      page: query.page,
      size: query.limit,
      totalItems
    })
  }
)

router.put(
  "/:id",
  requireJson,
  validate({ params: idParamsSchema, body: countryUpdateSchema }),
  async (req, res) => {
    const { params, body } = res.locals.input
    const result = await service.updateObject(params.id, body)
    apiResponse(res, result)
  }
)

router.delete("/:id", validate({ params: idParamsSchema }), async (req, res) => {
  const { id } = res.locals.input.params
  await service.removeObject(id)
  res.status(204).end()
})

export default router
