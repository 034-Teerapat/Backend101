import express from "express"
import { validate, requireJson } from "../middlewares/validate.js"
import { idParamsSchema } from "../schemas/common-schema.js"
import { hotelCreateSchema, hotelQuerySchema  } from "../schemas/hotels-schema.js"
import * as service from "../services/hotels-service.js"
import { apiResponse } from "./api-response.js"

const router = express.Router()

router.get("/",validate({query: hotelQuerySchema}), async (req, res) => {
    const [data, totalItems] = await service.getAllObjects(res.locals.input.query)
    const {page, limit: size} = res.locals.input.query
    const paginated = { page, size, totalItems }
    apiResponse(res, data, paginated)
})

router.get("/:id", validate({ params: idParamsSchema }), async (req, res) => {
  const { id } = res.locals.input.params
  const result = await service.getObject(id)
  apiResponse(res, result)
})

router.post("/", requireJson,validate({body: hotelCreateSchema}),async (req, res) => {
    const object = res.locals.input.body
    const result = await service.createObject(object)
    apiResponse(res, result, null, 201);
})

router.put("/:id",requireJson,validate({ params: idParamsSchema, body: hotelCreateSchema }),
  async (req, res) => {
    const {params, body} = res.locals.input
    const result = await service.updateObject(params.id, body)
    apiResponse(res, result)
  }
)

router.delete("/:id",validate({ params: idParamsSchema }),async (req, res) => {
    const { id } = res.locals.input.params
    await service.removeObject(id)
    res.status(204).end()
  }
)

export default router