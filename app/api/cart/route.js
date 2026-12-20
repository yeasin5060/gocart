import { prisma } from "@/src/db";
import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";

//update user cart
export async function POST(request){
    try {
        const {userId} = getAuth(request);
        if(!userId){
            return NextResponse.json({message : 'not authorized'},{status:401});
        }
        const {cart} = await request.json();

        await prisma.user.update({
            where : {id : userId},
            data : {cart : cart}
        });
        return NextResponse.json({message : 'cart updated' ,status : 200});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}

//get user cart
export async function GET(request){
    try {
        const {userId} = getAuth(request);
        if(!userId){
            return NextResponse.json({message : 'not authorized'},{status:401});
        }
        
        const user = await prisma.user.findUnique({
            where : {id : userId},
            select : {id : true, cart : true}
        });

       
        return NextResponse.json({user,message : 'get user cart successfully' ,status : 200});
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}
