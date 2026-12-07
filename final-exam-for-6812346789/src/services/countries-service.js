import { prisma } from "../configs/prisma-client.js"
import { AppError } from "../middlewares/error-handler.js"

export async function getAllObjects(query) {
  const { region, isActive, page, limit } = query

  const where = {}
  if (region !== undefined) where.region = region
  if (isActive !== undefined) where.isActive = isActive

  const [countries, totalItems] = await prisma.$transaction([
    prisma.countries.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        region: true,
        isActive: true,
        _count: { select: { hotels: true } }
      },
      orderBy: { code: "asc" },
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.countries.count({ where })
  ])
  const data = countries.map(({ _count, ...country }) => ({
    ...country,
    hotelCount: _count.hotels
  }))
  return [data, totalItems]
}

// ไม่พบ id -> P2025 (404), code ซ้ำ -> P2002 (409)
export async function updateObject(id, data) {
  return await prisma.countries.update({
    where: { id },
    data
  })
}

// ไม่พบ id -> P2025 (404), ยังมีโรงแรมอยู่ -> P2003 (409)
export async function removeObject(id) {
  return await prisma.countries.delete({
    where: { id }
  })
}

export async function getHotelsByCode(code, query) {
  const { isActive, page, limit } = query

  // 1) ประเทศมีจริงไหม
  const country = await prisma.countries.findUnique({ where: { code } })
  if (!country) {
    throw new AppError(404, `Country ${code} not found`)
  }

  // 2) เงื่อนไขของโรงแรม
  const where = { countryId: country.id }
  if (isActive !== undefined) where.isActive = isActive

  // 3) ดึงรายการ + นับจำนวน
  const [hotels, totalItems] = await prisma.$transaction([
    prisma.hotels.findMany({
      where,
      select: {
        id: true,
        hotelCode: true,
        name: true,
        city: true,
        starRating: true,
        pricePerNight: true
      },
      orderBy: [{ pricePerNight: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.hotels.count({ where })
  ])
  return [hotels, totalItems]
}