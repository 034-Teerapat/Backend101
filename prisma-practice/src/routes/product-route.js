import * as service from "../services/product-service.js"
import express from "express"

const router = express.Router()
import {
  productCreateSchema,
  productQuerySchema,
  productUpdateSchema
} from "../schemas/product-schema.js"
import {validate} from '../middlewares/validate.js';
import {idParamsSchema} from '../schemas/common-schema.js';
import {apiResponse} from "./api-response.js";

router.get("/", validate({query: productQuerySchema}), async (req, res) => {
    const [objects, totalItems] = await service.getAllObjects(res.locals.input.query)
    const {page, limit} = res.locals.input.query
    const paginated = {page, limit, totalItems}
    return apiResponse(res, objects, paginated)
})

router.get("/:id", validate({params: idParamsSchema}), async (req, res) => {
    const id = res.locals.input.params.id
    const object = await service.getObject(id)
    return apiResponse(res, object);
})

router.post("/", validate({body: productCreateSchema}), async (req, res) => {
    const object = res.locals.input.body;
    const insertedObject = await service.createObject(object);
    return apiResponse(res, insertedObject, null, 201);
})

router.put("/:id",
    validate({params: idParamsSchema, body: productCreateSchema})
    , async (req, res) => {
        const id = res.locals.input.params.id
        const object = await service.updateObject(id, res.locals.input.body)
        res.json(object)
    })

router.patch(
  "/:id",
  validate({params: idParamsSchema, body: productUpdateSchema }),
  async (req, res) => {
    const {params, body} = res.locals.input
    const object = await service.updateObject(params.id, body)
    apiResponse(res, object)
  }
)



router.delete("/:id", validate({params: idParamsSchema}), async (req, res) => {
    const id = res.locals.input.params.id
    await service.removeObject(id)
    res.status(204).end()
})

export default router