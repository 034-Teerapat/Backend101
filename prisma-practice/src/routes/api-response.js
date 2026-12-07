import httpStatus from "http-status";

export async function apiResponse(
    res, data, pagination = null, status = httpStatus.OK) {
    return await (pagination ?
            paginate(res, data, pagination, status.valueOf())
            : success(res, data, status.valueOf())
    )
}

/**
 * ส่ง Success Response ทั่วไป
 */
async function success(res, data, statusCode) {
    return res.status(statusCode).json({
        success: true,
        data: data,
        timestamp: new Date().toISOString(),
    });
}

/**
 * ส่ง Success Response สำหรับข้อมูลแบบ Paginated
 */
async function paginate(res, data, pagination, statusCode) {
    //console.log('data:',data);
    const {limit, page, totalItems} = pagination
    // แก้บั๊กข้อ 6: เดิมใช้ data.totalItems แต่ data คือ array ของรายการ ไม่มี property นี้ → total เป็น undefined
    // ทำให้ page * limit < total เป็น false เสมอ (เทียบตัวเลขกับ undefined) จึงใช้ totalItems จาก pagination แทน
    const total = totalItems;
    return res.status(statusCode).json({
        success: true,
        data,
        pagination: {
            page: page,
            limit: limit,
            total: totalItems,
            totalPages: Math.ceil(totalItems / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1
        },
        timestamp: new Date().toISOString()
    });
}


