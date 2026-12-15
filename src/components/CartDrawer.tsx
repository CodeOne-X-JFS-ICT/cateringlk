"use client";

import React from "react";
import Link from "next/link";
import { useOrder } from "@/context/OrderContext";

export default function CartDrawer() {
  const {
    cart,
    updateQty,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    cartTotalCount,
    cartSubtotal,
    orderType,
    verifiedLocation,
  } = useOrder();

  if (!isCartDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#FFFBF8] dark:bg-[#1a1614] h-full p-6 flex flex-col justify-between shadow-2xl border-l border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100">
        <div>
          <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-basket-shopping text-[#E36727] text-lg"></i>
              <h3 className="font-serif font-normal uppercase text-xl text-slate-900 dark:text-white">
                Your Basket
              </h3>
            </div>
            <button
              onClick={() => setIsCartDrawerOpen(false)}
              className="text-slate-400 hover:text-slate-900 dark:hover:text-white text-lg cursor-pointer"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E36727]/10 text-[#E36727] text-[11px] font-bold border border-[#E36727]/20 font-condensed uppercase tracking-wider">
            <span>
              {orderType === "delivery"
                ? `🛵 Delivery (${verifiedLocation})`
                : "🛍️ Takeaway Pick-Up"}
            </span>
          </div>

          {/* Cart Items List */}
          <div className="py-4 space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs">
                Your basket is currently empty.
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between items-center p-3 rounded-2xl bg-white dark:bg-[#26201d] border border-slate-200 dark:border-white/10 text-xs shadow-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                      <span>{item.name}</span>
                      {item.portion && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-[#E36727] dark:text-amber-400 border border-amber-500/20">
                          {item.portion}
                        </span>
                      )}
                      {item.is_available === false && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                          Out of Stock
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                      LKR {item.price.toLocaleString()} x {item.qty}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQty(item.id, -1)}
                      className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-[#1a1614] text-slate-800 dark:text-white font-bold cursor-pointer hover:bg-[#E36727] hover:text-white transition-colors"
                    >
                      -
                    </button>
                    <span className="font-bold text-[#E36727]">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => updateQty(item.id, 1)}
                      className="w-6 h-6 rounded-lg bg-[#E36727] text-white font-bold cursor-pointer hover:bg-amber-600 transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Drawer Footer Summary */}
        <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
          <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Items Count:</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {cartTotalCount} items
            </span>
          </div>
          <div className="flex justify-between text-sm font-extrabold">
            <span className="text-slate-900 dark:text-white">Subtotal:</span>
            <span className="gold-gradient-text text-lg">
              LKR {cartSubtotal.toLocaleString()}
            </span>
          </div>

          {cart.some((i) => i.is_available === false) ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold text-center flex items-center justify-center gap-1.5">
                <i className="fa-solid fa-triangle-exclamation"></i>
                <span>Item in basket is Out of Stock</span>
              </div>
              <button
                disabled
                className="w-full py-3.5 bg-slate-300 dark:bg-slate-700 text-slate-500 font-medium text-[13px] uppercase tracking-[2px] rounded-2xl cursor-not-allowed text-center block"
              >
                Checkout Blocked
              </button>
            </div>
          ) : (
            <Link
              href="/checkout"
              onClick={() => setIsCartDrawerOpen(false)}
              className={`butn-dark font-condensed w-full py-3.5 bg-[#aa8453] hover:bg-[#987242] text-white font-medium text-[14px] leading-normal uppercase tracking-[3px] rounded-2xl shadow-md transition-all cursor-pointer text-center block ${
                cart.length === 0 ? "pointer-events-none opacity-50" : ""
              }`}
            >
              Proceed to Checkout <i className="fa-solid fa-arrow-right ml-1"></i>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
