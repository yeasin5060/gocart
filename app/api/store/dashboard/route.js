import authSeller from "@/middlewares/authSeller";
import { prisma } from "@/src/db";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";


//get dashboard data for seller (total orders, total earning , total product)
export async function GET(request) {
    try {
        const {userId} = getAuth(request);
        const storeId = await authSeller(userId);

        if(!storeId){
            return NextResponse.json({message : 'not authorized'},{status:401});
        }

        // Fetch orders and products in parallel with minimal selected fields
        const [orders, products] = await Promise.all([
            prisma.order.findMany({
                where : {storeId},
                select : {total : true}
            }),
            prisma.product.findMany({
                where : {storeId},
                select : {id : true}
            }),
        ]);

        const ratings = products.length > 0
            ? await prisma.rating.findMany({
                where : {productId : {in : products.map(product => product.id)}},
                include : {
                    user : {select : {name : true, image : true}},
                    product : {select : {id : true, name : true, category : true}}
                }
            })
            : [];

        const dashboardData = {
            ratings,
            totalOrders : orders.length,
            totalEarnings : Math.round(orders.reduce((acc , order) => acc + order.total,0)),
            totalProducts : products.length
        }

        return NextResponse.json({dashboardData});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}