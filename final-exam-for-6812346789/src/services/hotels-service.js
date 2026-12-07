import {prisma} from '../configs/prisma-client.js'
import { AppError } from '../middlewares/error-handler.js'

export async function getObject(id) {
    const hotel =  await prisma.hotels.findUnique({
        include: {
            country: {
                select:{code: true, name: true}
            }
        },
        where: {id}
    })

    if(!hotel) {
        throw new AppError(404, `Hotel ${id} not found`)
    }

    return hotel
}

export async function getAllObjects(query) {
    const {countryCode, city, minStar, minPrice, maxPrice, isActive, sort, page, limit} = query

    const where = {}
    if(countryCode !== undefined) where.country = {code: countryCode}
    if(city !== undefined) where.city = {contains: city}
    if(minStar !== undefined) where.starRating = {gte: minStar}
    if (minPrice !== undefined && maxPrice !== undefined) {
        where.pricePerNight = {
          gte: minPrice,
          lte: maxPrice
        }
    }
    if(isActive !== undefined) where.isActive = isActive

    let orderBy = [{ id: "asc" }]
    if (sort === "price_asc") {
      orderBy = [{ pricePerNight: "asc" }, { id: "asc" }]
    } else if (sort === "price_desc") {
      orderBy = [{ pricePerNight: "desc" }, { id: "asc" }]
    } else if (sort === "star_desc") {
      orderBy = [{ starRating: "desc" }, { id: "asc" }]
    }

    const skip = (page - 1) * limit

    const [data, totalItems] = await prisma.$transaction([
      prisma.hotels.findMany({
        where,
        select: {
          id: true,
          hotelCode: true,
          name: true,
          city: true,
          starRating: true,
          pricePerNight: true,
          isActive: true,
          country: { select: { code: true } }
        },
        orderBy,
        skip,
        take: limit
      }),
      prisma.hotels.count({ where })
    ])
    return [data.map((h) => ({ ...h, country: h.country.code })), totalItems]
}

export async function updateObject(id, data) {
    return await prisma.hotels.update({
        where: {id},
        data: data
    })
}


export async function createObject(data) {
    return await prisma.hotels.create({
        data: data
    })
}

export async function removeObject(id) {
    return await prisma.hotels.delete({
        where: {id}
    })
}