import {prisma} from '../configs/prisma-client.js'
import {AppError} from "../middlewares/error-handler.js";

export async function getObject(id) {
    const row = await prisma.products.findUnique({
        include: {
            brand: {
                select: {id: true, name: true, countryOfOrigin: true}
            }
        },
        where: {id: id}
    });
    if (row == null) {
        throw new AppError(404,'No product found with id ' + id);
    }
    return row;
}

export async function getAllObjects(query, dto = null) {
    const {page, limit, brandId, name, color, minPrice, maxPrice, category, inStock, sort} = query;
    
    const defautDto = {
        sku: true, name: true, price: true, color: true,
        brand: {select: {name: true}}
    }
    dto = dto || defautDto

    const where = {};
    if (color !== undefined) {
        where.color = {contains: color,};
    }

    if (name !== undefined) {
        where.name = {contains: name,};
    }
    if (brandId !== undefined) {
        where.brandId = brandId;
    }
    if (minPrice !== undefined && maxPrice !== undefined) {
        where.price = {
            gte: minPrice,
            lte: maxPrice,
        }
    }

    if( category !== undefined ){
        where.category = category
    }

    if(inStock !== undefined) {
        where.stockQuantity = inStock ? { gt: 0 } : 0
    }

    let orderBy = [{id: "asc"}]
    if(sort === 'price_asc') {
        orderBy = [{price: "asc"}, {id: "asc"}]
    }else if(sort === 'price_desc'){
        orderBy = [{price: "desc"}, {id: "asc"}]
    }else if(sort === 'newest') {
        orderBy = [{ releaseDate: "desc"}, {id: "asc"}]
    }

    const skip = (page - 1) * limit;

    const [products, totalItems] = await prisma.$transaction([
      prisma.products.findMany({
        select: dto,
        where,
        skip,
        take: limit,
        orderBy
      }),
      prisma.products.count({ where })
    ])
    const productListDto = products.map(({brand, ...product}) => ({
        ...product,
        brand: brand.name
    }));
    return [productListDto, totalItems];
}

export async function updateObject(id, brand) {
    return await prisma.products.update({
        where: {id: id},
        data: brand
    });
}

export async function removeObject(id) {
    return await prisma.products.delete({
        where: {id: id}
    });
}

export async function createObject(brand) {
    return await prisma.products.create({
        data: brand
    });
}
