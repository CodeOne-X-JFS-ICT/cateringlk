"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useOrder, Product } from "@/context/OrderContext";
import { getProductImageUrl } from "@/lib/imageHelper";

interface DishGroup {
  key: string;
  name: string;
  category: string;
  desc: string;
  img: string;
  takeaway_img?: string;
  delivery_img?: string;
  portions: Product[];
}

export default function ProductsPage() {
  const router = useRouter();
  const {
    orderType,
    verifiedLocation,
    cart,
    addToCart,
    updateQty,
    cartTotalCount,
    cartSubtotal,
    toggleCartDrawer,
  } = useOrder();

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [fetchedProducts, setFetchedProducts] = useState<Product[]>([]);
  const [selectedPortions, setSelectedPortions] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("http://localhost:5050/api/public/products");
      if (!response.ok) throw new Error("Backend server responded with an error");
      const json = await response.json();

      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        // Flatten categories into an array of products
        const mappedProducts = json.data.flatMap((cat: any) =>
          (cat.products || []).map((p: any) => ({
            id: p.id.toString(),
            category: cat.slug,
            name: p.name,
            desc: p.description,
            price: typeof p.price === "string" ? parseFloat(p.price) : p.price,
            portion: p.portion_label,
            img: p.image_url,
            takeaway_img: p.takeaway_image_url,
            delivery_img: p.delivery_image_url,
            is_available: p.is_available !== false,
          }))
        );
        setFetchedProducts(mappedProducts);
        setError(null);
      } else {
        throw new Error("No menu products returned from database");
      }
    } catch (err: any) {
      console.error("Takeaway products fetch error:", err);
      setError("Menu cannot be fetched! Backend service is offline or unreachable.");
      setFetchedProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // Group individual portion products into dish cards
  const dishGroups = useMemo<DishGroup[]>(() => {
    const map = new Map<string, DishGroup>();
    fetchedProducts.forEach((p) => {
      const groupKey = `${p.category}_${p.name}`;
      if (!map.has(groupKey)) {
        map.set(groupKey, {
          key: groupKey,
          name: p.name,
          category: p.category,
          desc: p.desc,
          img: p.img,
          takeaway_img: p.takeaway_img,
          delivery_img: p.delivery_img,
          portions: [],
        });
      }
      map.get(groupKey)!.portions.push(p);
    });
    return Array.from(map.values());
  }, [fetchedProducts]);

  // Filter dish cards based on category tab and search query
  const filteredDishes = useMemo(() => {
    return dishGroups.filter((dish) => {
      const matchesCategory =
        activeCategory === "all" || dish.category === activeCategory;
      const matchesSearch =
        dish.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dish.desc.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [dishGroups, activeCategory, searchQuery]);

  const categoryTabs = [
    { key: "all", label: "All Items" },
    { key: "rice", label: "🍚 Rice Range" },
    { key: "kottu", label: "🥘 Kottu Range" },
    { key: "noodles", label: "🥢 Noodles Range" },
    { key: "special", label: "🔥 Special Range" },
    { key: "bites", label: "🍗 Bite Range" },
  ];

  return (
    <div className="w-full min-h-screen py-10 transition-colors duration-300 font-sans bg-white dark:bg-[#0f0d0c] text-slate-800 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header & Order Mode Status Banner */}
        <div className="p-4 rounded-3xl bg-[#E36727]/10 border border-[#E36727]/30 flex flex-col sm:flex-row justify-between items-center gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#E36727] text-white flex items-center justify-center text-lg shadow-md shrink-0">
              <i
                className={`fa-solid ${orderType === "delivery" ? "fa-motorcycle" : "fa-bag-shopping"
                  }`}
              ></i>
            </span>
            <div>
              <div className="text-[10px] uppercase font-bold text-[#E36727] tracking-wider">
                Active Order Mode
              </div>
              <div className="font-serif font-bold text-base text-slate-900 dark:text-white">
                {orderType === "delivery"
                  ? `🛵 Express 6km Delivery Order (${verifiedLocation})`
                  : "🛍️ Takeaway Pick-Up Order (Handapangoda Counter)"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/takeaway&delivery")}
              className="px-4 py-2 bg-slate-200 dark:bg-[#26201d] hover:bg-slate-300 dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
            >
              Change Mode
            </button>
          </div>
        </div>

        {/* Page Headline & Search */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-[#E36727] text-xs font-extrabold uppercase tracking-widest bg-[#E36727]/10 px-3.5 py-1 rounded-full border border-[#E36727]/20 inline-block font-condensed">
              Catering by Ahas Gawwa
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal uppercase text-slate-900 dark:text-white mt-2">
              Takeaway & Delivery Menu
            </h1>
          </div>

          {/* Search Bar */}
          <div className="w-full md:w-72">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Rice, Kottu, Biriyani, Bites..."
                className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#E36727] font-medium"
              />
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-3 text-slate-400 text-xs"></i>
            </div>
          </div>
        </div>

        {/* Category Ranges Filter Tabs */}
        <div className="flex overflow-x-auto gap-2.5 pb-2 no-scrollbar">
          {categoryTabs.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setActiveCategory(cat.key)}
              className={`px-5 py-2.5 rounded-2xl text-[13px] leading-[15px] font-normal shrink-0 transition-all cursor-pointer font-condensed uppercase tracking-[2.5px] ${activeCategory === cat.key
                  ? "bg-[#aa8453] text-white shadow-md"
                  : "bg-slate-100 dark:bg-[#26201d] text-slate-700 dark:text-slate-300 hover:text-[#aa8453]"
                }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="flex flex-col justify-center items-center py-24 space-y-3">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#E36727]"></div>
            <p className="text-xs text-slate-500 font-bold animate-pulse">Loading live menu from backend...</p>
          </div>
        ) : error || fetchedProducts.length === 0 ? (
          <div className="py-16 px-6 rounded-3xl bg-red-500/10 border-2 border-red-500/30 text-center space-y-4 max-w-2xl mx-auto my-6 shadow-sm">
            <div className="w-16 h-16 rounded-3xl bg-red-500/20 text-red-500 flex items-center justify-center text-3xl mx-auto shadow-xs">
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h3 className="font-serif font-extrabold text-2xl sm:text-3xl text-red-600 dark:text-red-400">
              Menu cannot be fetched!
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
              All takeaway and delivery menu items must be rendered through the backend server. The backend is currently offline or unreachable. Please verify that the backend is running and try again.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={fetchProducts}
                className="butn-dark font-condensed px-6 py-3 bg-[#aa8453] hover:bg-[#987242] text-white font-medium text-[14px] leading-normal uppercase tracking-[3px] rounded-2xl shadow-lg transition-all cursor-pointer transform hover:scale-105 active:scale-95"
              >
                <i className="fa-solid fa-arrows-rotate mr-2"></i> Try Again
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDishes.length === 0 ? (
              <div className="col-span-full text-center py-12 text-slate-500 text-xs">
                No menu items found matching your search filter.
              </div>
            ) : (
              filteredDishes.map((dish) => {
                // Determine currently selected portion variant for this dish card
                const activePortionProduct =
                  dish.portions.find((p) => p.id === selectedPortions[dish.key]) ||
                  dish.portions[0];

                const isPortionAvailable = activePortionProduct.is_available !== false;
                const cartItem = cart.find((item) => item.id === activePortionProduct.id);
                const qty = cartItem ? cartItem.qty : 0;

                return (
                  <div
                    key={dish.key}
                    className={`bg-[#FFFBF8] dark:bg-[#1a1614] border rounded-3xl overflow-hidden shadow-md transition-all flex flex-col justify-between ${
                      isPortionAvailable
                        ? "border-slate-200 dark:border-white/10 hover:border-[#E36727]"
                        : "border-rose-300/40 dark:border-rose-900/30"
                    }`}
                  >
                    <div>
                      {/* Image Banner */}
                      <div className="relative h-48 overflow-hidden bg-slate-900">
                        <img
                          src={getProductImageUrl(activePortionProduct.img || dish.img)}
                          alt={dish.name}
                          onError={(e) => {
                            e.currentTarget.src = "http://localhost:5050/productimg/default-food.svg";
                          }}
                          className={`w-full h-full object-cover hover:scale-105 transition-transform duration-500 ${
                            !isPortionAvailable ? "grayscale-60 contrast-90 opacity-80" : ""
                          }`}
                        />
                        {!isPortionAvailable && (
                          <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center z-20 pointer-events-none gap-1.5 p-4 text-center">
                            <span className="bg-rose-600 text-white px-3.5 py-1.5 rounded-full font-black text-xs uppercase tracking-widest shadow-2xl border border-white/20 flex items-center gap-1.5">
                              <i className="fa-solid fa-ban text-[11px]"></i>
                              <span>Out of Stock</span>
                            </span>
                            <span className="text-[11px] text-white/90 font-semibold drop-shadow">
                              Temporarily unavailable for order
                            </span>
                          </div>
                        )}
                        <span className="absolute top-3 left-3 bg-black/75 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-extrabold text-amber-400 z-10">
                          {activePortionProduct.portion}
                        </span>
                      </div>

                      {/* Content & Portion Selector */}
                      <div className="p-4 space-y-3">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-serif font-bold text-base text-slate-900 dark:text-white">
                              {dish.name}
                            </h3>
                            {!isPortionAvailable && (
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 shrink-0">
                                Out of Stock
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                            {dish.desc}
                          </p>
                        </div>

                        {/* Interactive Portion Selector Pills */}
                        {dish.portions.length > 1 && (
                          <div className="space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Choose Portion:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {dish.portions.map((portionItem) => {
                                const isSelected =
                                  portionItem.id === activePortionProduct.id;
                                const itemInStock = portionItem.is_available !== false;

                                return (
                                  <button
                                    key={portionItem.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedPortions((prev) => ({
                                        ...prev,
                                        [dish.key]: portionItem.id,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                                      isSelected
                                        ? itemInStock
                                          ? "bg-[#E36727] text-white border-[#E36727] shadow-xs"
                                          : "bg-rose-600 text-white border-rose-600 shadow-xs"
                                        : itemInStock
                                        ? "bg-slate-100 dark:bg-[#26201d] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-[#E36727]/50"
                                        : "bg-slate-100/60 dark:bg-[#1f1917] text-slate-400 dark:text-slate-500 border-dashed border-slate-300 dark:border-slate-800"
                                    }`}
                                  >
                                    <span className={!itemInStock && !isSelected ? "line-through opacity-75" : ""}>
                                      {portionItem.portion}
                                    </span>
                                    {!itemInStock && (
                                      <span
                                        className={`text-[9px] font-black uppercase px-1 py-0.2 rounded ${
                                          isSelected ? "bg-black/30 text-white" : "text-rose-500 bg-rose-500/10"
                                        }`}
                                      >
                                        Sold Out
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="p-4 pt-3 flex justify-between items-center border-t border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-black/10">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                            {activePortionProduct.portion}
                          </span>
                          {!isPortionAvailable && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                              Unavailable
                            </span>
                          )}
                        </div>
                        <div className={`font-serif font-extrabold text-base ${isPortionAvailable ? "text-[#E36727]" : "text-slate-400"}`}>
                          LKR {activePortionProduct.price.toLocaleString()}
                        </div>
                      </div>

                      {!isPortionAvailable ? (
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold text-xs rounded-xl shadow-none cursor-not-allowed flex items-center gap-1.5 border border-slate-300/40 dark:border-slate-700/40 select-none"
                          title="This portion is currently out of stock"
                        >
                          <i className="fa-solid fa-ban text-[11px] text-rose-500"></i>
                          <span>Sold Out</span>
                        </button>
                      ) : qty > 0 ? (
                        <div className="flex items-center gap-2 bg-[#E36727]/10 border border-[#E36727]/30 px-2 py-1 rounded-xl text-xs">
                          <button
                            onClick={() => updateQty(activePortionProduct.id, -1)}
                            className="w-6 h-6 rounded-lg bg-[#E36727] text-white font-bold cursor-pointer hover:bg-amber-600 transition-colors"
                          >
                            -
                          </button>
                          <span className="font-bold text-[#E36727] px-1">
                            {qty}
                          </span>
                          <button
                            onClick={() => updateQty(activePortionProduct.id, 1)}
                            className="w-6 h-6 rounded-lg bg-[#E36727] text-white font-bold cursor-pointer hover:bg-amber-600 transition-colors"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(activePortionProduct)}
                          className="px-4 py-2 bg-[#E36727] hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer transform hover:scale-105 active:scale-95"
                        >
                          + Add to Basket
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* STICKY FLOATING CART BAR */}
      {cartTotalCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-8 z-30 animate-in slide-in-from-bottom-5 duration-300">
          <button
            onClick={toggleCartDrawer}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#E36727] to-amber-600 text-white font-extrabold text-xs uppercase tracking-wider shadow-2xl flex items-center gap-3 transition-all hover:scale-105 active:scale-95 cursor-pointer border border-amber-400/30"
          >
            <i className="fa-solid fa-basket-shopping text-base"></i>
            <span>Cart ({cartTotalCount} items)</span>
            <span className="bg-black/30 px-2.5 py-1 rounded-xl font-mono">
              LKR {cartSubtotal.toLocaleString()}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
