import { prisma } from "@/src/db";
import { NextResponse } from "next/server";
import Stripe from "stripe";


const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export async function POST(request) {
    try {
        const body = await request.text();
        const sig = request.headers.get('stripe-signature');

        const event = stripe.webhooks.constructEvent(body,sig,process.env.STRIPE_WEBHOOK_SECRET);

        const handlePaymentIntent = async (paymentIntentId, isPaid) => {
            const session = await stripe.checkout.sessions.list({
                payment_intent : paymentIntentId
            });

            const {orderIds,userId,appId} = session.data[0].metadata

            if(appId !== 'gocart'){
                return NextResponse.json({received : true , message : 'Invalid app id'});
            }

            const orderIdsArray = orderIds.split(',');

            if(isPaid){
                await Promise.all([
                    prisma.order.updateMany({
                        where : {id : {in : orderIdsArray}},
                        data : {isPaid : true}
                    }),
                    prisma.user.update({
                        where : {id : userId},
                        data : {cart : {}}
                    })
                ]);
            }else{
                await prisma.order.deleteMany({
                    where: {id : {in : orderIdsArray}}
                });
            }
        }

        switch (event.type) {
            case 'payment_intent.succeeded':{
                await handlePaymentIntent(event.data.object.id, true);
                break;
            }
            
            case 'payment_intent.canceled':{
                await handlePaymentIntent(event.data.object.id, false);
                break;
            }
        
            default:
                console.log('Unhandled evnet type:', event.type);
                break;
        }
        return NextResponse.json({received : true});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}