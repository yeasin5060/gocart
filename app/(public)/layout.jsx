'use client'
import Banner from "@/components/Banner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchProducts } from "@/lib/features/product/productSlice";
import { fetchCart, uploadCart } from "@/lib/features/cart/cartSlice";
import { useAuth, useUser } from "@clerk/nextjs";
import { fetchAddress } from "@/lib/features/address/addressSlice";
import { fetchUserRating } from "@/lib/features/rating/ratingSlice";

export default function PublicLayout({ children }) {

    const dispatch = useDispatch();
    const {user} = useUser();
    const {getToken} = useAuth();
    const hasHydratedCartRef = useRef(false);

    const {cartItems, loaded: cartLoaded} = useSelector((state) => state.cart);

    // Fetch public catalog once on mount
    useEffect (()=> {
        dispatch(fetchProducts({}));
    },[dispatch]);

    // Fetch user-specific data in parallel once when signed in (not on every cart change!)
    useEffect (()=> {
        if(user){
            dispatch(fetchCart({getToken}));
            dispatch(fetchAddress({getToken}));
            dispatch(fetchUserRating({getToken}));
        }
    },[user, dispatch, getToken]);

    // Only sync cart to server after initial cart load and subsequent user mutations
    useEffect (()=> {
        if(!user){
            hasHydratedCartRef.current = false;
            return;
        }
        if(!cartLoaded) return;
        if(!hasHydratedCartRef.current){
            hasHydratedCartRef.current = true;
            return;
        }
        dispatch(uploadCart({getToken}));
    },[cartItems, cartLoaded, user, dispatch, getToken]);

    return (
        <>
            <Banner />
            <Navbar />
            {children}
            <Footer />
        </>
    );
}