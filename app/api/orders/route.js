import { prisma } from "@/src/db";
import { getAuth } from "@clerk/nextjs/server";
import { PaymentMethod } from "@prisma/client";
import { NextResponse } from "next/server";
import Stripe from "stripe";

export async function POST(request) {
    try {
        const {userId , has} = getAuth(request);
        if(!userId) {
            return NextResponse.json({message : 'not authorized'},{status : 401});
        }

        const {addressId, items, couponCode, paymentMethod} = await request.json();

        //check if all required fields are present
        if(!addressId || !paymentMethod || !Array.isArray(items) || items.length === 0) {
            return NextResponse.json({message : 'missing order details'},{status : 400});
        }

        const normalizedCouponCode = couponCode ? couponCode.toUpperCase() : null;
        const itemIds = [...new Set(items.map((item) => item.id))];

        // Run independent lookups in parallel (eliminates N+1 product queries)
        const [coupon, existingOrder, products] = await Promise.all([
            normalizedCouponCode
                ? prisma.coupon.findUnique({ where: { code: normalizedCouponCode } })
                : Promise.resolve(null),
            normalizedCouponCode
                ? prisma.order.findFirst({ where: { userId }, select: { id: true } })
                : Promise.resolve(null),
            prisma.product.findMany({
                where: { id: { in: itemIds } },
                select: { id: true, price: true, storeId: true },
            }),
        ]);

        if(normalizedCouponCode && !coupon){
            return NextResponse.json({message : 'Coupon not found'},{status : 404});
        }

        if(coupon && coupon.forNewUser && existingOrder){
            return NextResponse.json({message : 'Coupon valid for new user only'},{status : 400});
        }

        const isPlusMember = has({plan:'plus'});

        if(coupon && coupon.forMember && !isPlusMember){
            return NextResponse.json({message : 'Coupon valid for members only'},{status : 400});
        }

        // Index products in a Map for O(1) lookup
        const productMap = new Map(products.map((product) => [product.id, product]));
        const ordersByStore = new Map();

        for(const item of items){
            const product = productMap.get(item.id);
            if(!product){
                return NextResponse.json({message : `Product not found: ${item.id}`},{status : 404});
            }
            const storeId = product.storeId;

            if(!ordersByStore.has(storeId)){
                ordersByStore.set(storeId, []);
            }
            ordersByStore.get(storeId).push({...item, price: product.price});
        }

        let fullAmount = 0;
        let isShippingAdded = false;

        // Prepare order payloads first so DB inserts can run in parallel
        const orderPayloads = [];
        for(const [storeId, sellerItems] of ordersByStore.entries()){
            let total = sellerItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
            if(coupon){
                total -= (total * coupon.discount) / 100;
            }
            
            if(!isPlusMember && !isShippingAdded){
                total += 5;
                isShippingAdded = true;
            }

            const roundedTotal = parseFloat(total.toFixed(2));
            fullAmount += roundedTotal;

            orderPayloads.push({
                userId,
                storeId,
                addressId,
                total : roundedTotal,
                paymentMethod,
                isCouponUsed : Boolean(coupon),
                coupon : coupon || {},
                orderItems : {
                    create : sellerItems.map((item) => ({
                        productId : item.id,
                        quantity : item.quantity,
                        price : item.price
                    }))     
                }
            });
        }

        const createdOrders = await Promise.all(
            orderPayloads.map((data) => prisma.order.create({ data, select: { id: true } }))
        );
        const orderIds = createdOrders.map((order) => order.id);

        if(paymentMethod === 'STRIPE'){
            const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
            const origin = request.headers.get('origin');
            const session = await stripe.checkout.sessions.create({
                payment_method_types : ['card'],
                line_items : [{
                    price_data: {
                        currency: 'usd',
                        product_data: {
                            name: 'Order'
                        },
                        unit_amount: Number(Math.round(fullAmount * 100))
                    },
                    quantity : 1
                }],
                expires_at : Math.floor(Date.now()/1000) + 30 * 60, // current time + 30 minutes
                mode : 'payment',
                success_url : `${origin}/loading?nextUrl=orders`,
                cancel_url : `${origin}/cart`,
                metadata : {
                    orderIds : orderIds.join(','),
                    userId,
                    appId : 'gocart'
                }
            });
            return NextResponse.json({session});
        }

        // clear the cart
        await prisma.user.update({
            where : {id : userId},
            data : {cart : {}}
        });

        return NextResponse.json({message : 'order created successfully'});
        
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}

//get all orders for a user
export async function GET(request) {
    try {
        const {userId} = getAuth(request);

        if(!userId){
            return NextResponse.json({message : 'not authorized'},{status : 401});
        }

        const orders = await prisma.order.findMany({
            where : {userId, OR : [
                {paymentMethod : PaymentMethod.COD},
                {AND : [{paymentMethod : PaymentMethod.STRIPE},{isPaid : true}]}
            ]},
            include : {
                orderItems : {include : {product : true}},
                address : true
            },
            orderBy : {createdAt : 'desc'}
        });

        return NextResponse.json({orders, message : 'orders fetched successfully'});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}