import { prisma } from "@/src/db"

const authSeller = async (userId) => {
    try {
        if (!userId) return false;
        const user = await prisma.user.findUnique({
            where : {id : userId},
            select : {store : {select : {id : true, status : true}}}
        });

        if(user?.store?.status === 'approved'){
            return user.store.id
        }
        return false
    } catch (error) {
        console.error(error);
        return false
    }
}

export default authSeller