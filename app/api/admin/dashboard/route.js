import authAdmin from "@/middlewares/authAdmin";
import { prisma } from "@/src/db";
import { getAuth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";


//get dashboard data for admin (total orders, total stores , total products, total revenue)

export async function GET(request) {
    try {
        const {userId} = getAuth(request);
        const isAdmin = await authAdmin(userId);

        if(!isAdmin){
            return NextResponse.json({message : 'not authorized'},{status:401});
        }
        
        // Run independent DB queries in parallel
        const [stores, products, allOrders] = await Promise.all([
            prisma.store.count(),
            prisma.product.count(),
            prisma.order.findMany({
                select : {
                    createdAt : true,
                    total : true
                }
            }),
        ]);

        const orders = allOrders.length;
        const totalRevenue = allOrders.reduce((sum, order) => sum + order.total, 0);
        const revenue = totalRevenue.toFixed(2);

        const dashboardData = {
           orders,
           stores,
           products,
           revenue,
           allOrders
        }

        return NextResponse.json({dashboardData});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}