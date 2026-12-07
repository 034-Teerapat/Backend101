import * as service from "../services/brand-service.js"
import { validate, requireJson } from "../middlewares/validate.js"
import { idParamsSchema } from "../schemas/common-schema.js"
import {
  brandCreateSchema,
  brandUpdateSchema,
  brandQuerySchema,
  brandProductsQuerySchema
} from "../schemas/brand-schema.js"
import {apiResponse} from "./api-response.js"
import express from "express"

const router = express.Router()

router.get("/", validate({ query: brandQuerySchema }), async (req, res) => {
  const [objects, totalItems] = await service.getAllObjects(res.locals.input.query)
  const {page, limit} = res.locals.input.query
  const paginated = { page, limit, totalItems }
  apiResponse(res, objects, paginated)}
)

router.get("/:id", validate({ params: idParamsSchema }), async (req, res) => {
  const id =  res.locals.input.params.id
  const object = await service.getObject(id)
  apiResponse(res, object)
})

router.get("/:id/products",
  validate({ params: idParamsSchema, query: brandProductsQuerySchema }),
  async (req, res) => {
    const {params, query} = res.locals.input
    const [item,totalItems] = await service.getProductsByBrand(params.id, query)
    const {page, limit} = query
    apiResponse(res, item, { page, limit, totalItems })
  }
)


router.post("/", requireJson ,validate({ body: brandCreateSchema }), async (req, res) => {
  const object = res.locals.input.body
  const result = await service.createObject(object)
  apiResponse(res, result, null, 201)
})

// router.put("/:id", async (req, res) => {
//     const id = req.params.id
//     const object = await service.updateObject(id, req.body)
//     res.json(object)
// })

router.patch(
  "/:id",
  requireJson,
  validate({ params: idParamsSchema, body: brandUpdateSchema }),
  async (req, res) => {
    const {params, body} = res.locals.input
    const result = await service.updateObject(params.id, body )
    apiResponse(res, result)
  }
)


router.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  async (req, res) => {
    const id = res.locals.input.params.id
    await service.removeObject(id)
    res.status(204).end()
  }
)

export default router