import { prisma } from "@/src/db";
import { NextResponse } from "next/server";


export async function GET(request){
    try {
       const storeId = request.nextUrl.searchParams.get('storeId');

       const products = await prisma.product.findMany({
            where : {
                inStock : true,
                store : { isActive : true },
                ...(storeId ? { storeId } : {}),
            },
            include : {
                rating : {
                    select : {
                        createdAt : true , rating : true, review : true,
                        user : {select : {name : true , image : true}}
                    }
                },
                store : {
                    select : {
                        id : true,
                        name : true,
                        username : true,
                        logo : true,
                        isActive : true,
                    }
                }
            },
            orderBy : {createdAt : 'desc'}
       });

        return NextResponse.json(
            {products, status : 200},
            {
                headers : {
                    'Cache-Control' : 'public, s-maxage=60, stale-while-revalidate=300',
                }
            }
        );
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}
