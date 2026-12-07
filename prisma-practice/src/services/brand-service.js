import {prisma} from '../configs/prisma-client.js'
import {AppError} from "../middlewares/error-handler.js";

export async function getObject(id) {
    const row = await prisma.brands.findUnique({
      where: { id: id },
      include: {
          _count: { select: { products : true}}
      }
    })

    if(!row){
        throw new AppError(404,"No brand found with id " + id)
    }

    const { _count, ...brand } = row
    return { ...brand, productCount: _count.products }
}

export async function getProductsByBrand(id, query) {
  const {page, limit, status} = query

  const brand = await prisma.brands.findUnique({
    select: {id: true},
    where: {id}
  })

  if(!brand){
    throw new AppError(404, "No brand found with id " + id)
  }

  const where = { brandId: id }
  if(status !== undefined) where.status = status

  const [item, totalItems] = await prisma.$transaction([
    prisma.products.findMany({
      where,
      select: {
        sku: true,
        name: true,
        price: true,
        color: true,
        stockQuantity: true,
        status: true
      },
      orderBy: { id: "asc" },
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.products.count({ where })
  ])
  return [item,totalItems]
}

export async function getAllObjects(query) {
    const { name, countryOfOrigin, isActive, page, limit } = query

    const where = {}
    if(name !== undefined) where.name = { contains : name}
    if (countryOfOrigin !== undefined) where.countryOfOrigin = { contains: countryOfOrigin }
    if (isActive !== undefined) where.isActive = isActive

    const [rows, totalItem] = await prisma.$transaction([
        prisma.brands.findMany({
            where,
            select: {
                id: true,
                name: true,
                countryOfOrigin: true,
                isActive: true,
                _count: {select: {products: true}}
            },
            orderBy: {name: "asc"},
            skip: (page - 1) * limit,
            take: limit
        }),
        prisma.brands.count({where})
    ])

    const objects = rows.map(({ _count, ...brand }) => ({
      ...brand,
      productCount: _count.products
    }))
    return [ objects, totalItem ]
}

export async function updateObject(id, brand) {
    return await prisma.brands.update({
        where: { id : id},
        data : brand
    });
}

export async function removeObject(id) {
    return await prisma.brands.delete({
        where: {id : id}
    });
}

export async function createObject(brand) {
    return await prisma.brands.create({
        data : brand
    });
}


