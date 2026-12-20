import { prisma } from "@/src/db";
import { NextResponse } from "next/server";

//get store info & store products
export async function GET(request) {
    try {
        //get store username from query params
        const usernameParam = request.nextUrl.searchParams.get('username');
        const username = usernameParam?.toLowerCase();
        
        if(!username){
            return NextResponse.json({message : 'missing username'},{status:400});
        }
        // get store info and instock products with rating
        const store = await prisma.store.findUnique({
            where: {
                username,
                isActive: true
            },
            select: {
                id: true,
                name: true,
                username: true,
                description: true,
                logo: true,
                address: true,
                email: true,
                Product: {
                    where: { inStock: true },
                    orderBy: { createdAt: 'desc' },
                    include: {
                        rating: {
                            select: {
                                rating: true,
                                review: true,
                                createdAt: true,
                            }
                        }
                    }
                }
            }
        });

        if(!store){
            return NextResponse.json({message : 'store not found'},{status:404});
        }

        return NextResponse.json(
            {store},
            {
                headers: {
                    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
                }
            }
        );
    } catch (error) {
        console.error(error);
        return NextResponse.json({message : error.message},{status:400});
    }
}