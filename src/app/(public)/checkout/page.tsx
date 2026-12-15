"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOrder } from "@/context/OrderContext";
import MapPinPicker, { calculateDistanceKm, findZoneCoordinates } from "@/components/MapPinPicker";

const TAKEAWAY_PAYMENT_OPTIONS = [
  { label: "Cash on Collection", code: "Cash on Collection", icon: "fa-solid fa-money-bill-wave" },
  { label: "Card Payment", code: "Card Payment", icon: "fa-solid fa-credit-card" },
  { label: "Online Transaction", code: "Online Transaction", icon: "fa-solid fa-building-columns" },
];

const DELIVERY_PAYMENT_OPTIONS = [
  { label: "Cash on Delivery", code: "Cash on Delivery", icon: "fa-solid fa-money-bill-wave" },
  { label: "Card Payment", code: "Card Payment", icon: "fa-solid fa-credit-card" },
  { label: "Online Transaction", code: "Online Transaction", icon: "fa-solid fa-building-columns" },
];

export default function CheckoutPage() {
  const router = useRouter();
  const {
    cart,
    cartSubtotal,
    orderType,
    setOrderType,
    verifiedLocation,
    deliveryZoneId,
    deliveryCoords,
    distanceKm: contextDistanceKm,
    transportLevel,
    setTransportLevel,
    deliveryFee: contextDeliveryFee,
    setDeliveryFee,
    clearCart,
  } = useOrder();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [timeSlot, setTimeSlot] = useState("ASAP (30-40 mins)");
  const [address, setAddress] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(() => {
    if (deliveryCoords) return deliveryCoords;
    const defaultCoords = findZoneCoordinates(verifiedLocation);
    return defaultCoords ? { lat: defaultCoords[0], lng: defaultCoords[1] } : null;
  });
  const [distanceFromHub, setDistanceFromHub] = useState<number | null>(contextDistanceKm || null);
  const [isOutOfRadius, setIsOutOfRadius] = useState<boolean>(() => {
    if (deliveryCoords) {
      return calculateDistanceKm(deliveryCoords.lat, deliveryCoords.lng) > 6.0;
    }
    if (contextDistanceKm !== null && contextDistanceKm !== undefined) {
      return contextDistanceKm > 6.0;
    }
    const defaultCoords = findZoneCoordinates(verifiedLocation);
    if (defaultCoords) {
      return calculateDistanceKm(defaultCoords[0], defaultCoords[1]) > 6.0;
    }
    return false;
  });

  useEffect(() => {
    if (deliveryCoords) {
      setUserCoords((prev) => {
        if (!prev || prev.lat !== deliveryCoords.lat || prev.lng !== deliveryCoords.lng) {
          return deliveryCoords;
        }
        return prev;
      });
      const straight = calculateDistanceKm(deliveryCoords.lat, deliveryCoords.lng);
      setIsOutOfRadius(straight > 6.0);
    }
  }, [deliveryCoords]);

  const paymentOptions =
    orderType === "takeaway" ? TAKEAWAY_PAYMENT_OPTIONS : DELIVERY_PAYMENT_OPTIONS;

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState(
    orderType === "takeaway" ? "Cash on Collection" : "Cash on Delivery"
  );

  useEffect(() => {
    if (orderType === "takeaway") {
      setPaymentMethod((prev) =>
        prev === "Cash on Collection" || prev === "Card Payment" || prev === "Online Transaction"
          ? prev
          : "Cash on Collection"
      );
      setIsOutOfRadius(false);
      if (errorMsg === "You are in out of 6km radius, Delivery unavailable") {
        setErrorMsg(null);
      }
    } else {
      setPaymentMethod((prev) =>
        prev === "Cash on Delivery" || prev === "Card Payment" || prev === "Online Transaction"
          ? prev
          : "Cash on Delivery"
      );
    }
  }, [orderType, errorMsg]);

  // Modal States
  // 1. Payment Timing Choice Modal (Pay Now vs Pay on Outlet)
  const [isPaymentTimingModalOpen, setIsPaymentTimingModalOpen] = useState(false);

  // 2. Card Payment Gateway Modal
  const [isCardGatewayModalOpen, setIsCardGatewayModalOpen] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [cardError, setCardError] = useState<string | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // 3. Bank Transfer Details Modal (Catering By Ahasgawwa Bank details)
  const [isBankDetailsModalOpen, setIsBankDetailsModalOpen] = useState(false);
  const [isAccCopied, setIsAccCopied] = useState(false);

  // 4. Receipt Modal State
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [receiptDetails, setReceiptDetails] = useState<{
    orderId: string;
    custName: string;
    custPhone: string;
    mode: string;
    time: string;
    payment: string;
    total: number;
    requiresSlip?: boolean;
  } | null>(null);

  const deliveryFee = orderType === "delivery" ? (contextDeliveryFee || 250) : 0;
  const grandTotal = cartSubtotal + deliveryFee;

  const handleCopyAccount = () => {
    navigator.clipboard.writeText("882100921104");
    setIsAccCopied(true);
    setTimeout(() => setIsAccCopied(false), 2500);
  };

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "").slice(0, 16);
    const formatted = raw.replace(/(\d{4})/g, "$1 ").trim();
    setCardNumber(formatted);
  };

  const handleCardExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\D/g, "").slice(0, 4);
    if (raw.length >= 3) {
      raw = raw.slice(0, 2) + "/" + raw.slice(2);
    }
    setCardExpiry(raw);
  };

  // Execute actual order placement in DB
  const executeOrderPlacement = async (
    methodToSubmit: string,
    isSlipRequired: boolean = false,
    statusPayment: "PENDING" | "PAID" = "PENDING"
  ) => {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const payload = {
        order_type: orderType.toUpperCase(),
        customer_name: name.trim(),
        customer_phone: phone.trim(),
        customer_email: email.trim() || null,
        delivery_address: orderType === "delivery" ? address.trim() : null,
        delivery_zone_id: orderType === "delivery" ? (deliveryZoneId || 1) : null,
        verified_location: verifiedLocation,
        latitude: orderType === "delivery" ? userCoords?.lat : null,
        longitude: orderType === "delivery" ? userCoords?.lng : null,
        distance_km: orderType === "delivery" ? distanceFromHub : null,
        time_slot: timeSlot,
        payment_method: methodToSubmit,
        payment_status: statusPayment,
        special_instructions: specialInstructions.trim() || null,
        items: cart.map((item) => ({
          product_id: parseInt(item.id, 10),
          quantity: item.qty,
        })),
      };

      const res = await fetch("http://localhost:5050/api/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to process order. Please try again.");
      }

      const orderData = json.data;
      const ref = orderData.order_ref;

      const details = {
        orderId: ref,
        custName: orderData.customer_name,
        custPhone: orderData.customer_phone,
        mode: `${orderData.order_type} (${orderData.verified_location || "Pick-up"})`,
        time: orderData.time_slot || timeSlot,
        payment: orderData.payment_method,
        total: parseFloat(orderData.grand_total),
        requiresSlip: isSlipRequired,
      };

      setReceiptDetails(details);
      setIsReceiptOpen(true);
      clearCart();
      return true;
    } catch (err: any) {
      console.error("Order placement error:", err);
      setErrorMsg(err.message || "An unexpected error occurred while placing your order.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  // Place Order Button Click Handler
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (orderType === "delivery") {
      if (isOutOfRadius) {
        setErrorMsg("You are in out of 6km radius, Delivery unavailable");
        return;
      }
      if (!address.trim()) {
        setErrorMsg("Please enter your complete delivery street address.");
        return;
      }
    }

    if (!name.trim()) {
      setErrorMsg("Please enter your full name.");
      return;
    }

    if (!phone.trim()) {
      setErrorMsg("Please enter your phone / WhatsApp number.");
      return;
    }

    setErrorMsg(null);

    // If Cash on Collection or Cash on Delivery:
    // Place order directly without intermediate popup menu
    if (paymentMethod === "Cash on Collection" || paymentMethod === "Cash on Delivery") {
      await executeOrderPlacement(paymentMethod, false);
      return;
    }

    // If Card Payment or Online Transaction:
    // Show intermediate popup menu with "Pay Now" and "Pay on Outlet"
    setCardHolder(name.trim());
    setIsPaymentTimingModalOpen(true);
  };

  // Popup Menu Action: Pay Now
  const handlePayNowChoice = () => {
    setIsPaymentTimingModalOpen(false);
    if (paymentMethod === "Card Payment") {
      setIsCardGatewayModalOpen(true);
    } else if (paymentMethod === "Online Transaction") {
      setIsBankDetailsModalOpen(true);
    }
  };

  // Popup Menu Action: Pay on Outlet / Pay On Delivered
  const handlePayOnOutletChoice = async () => {
    setIsPaymentTimingModalOpen(false);
    const method = orderType === "delivery" ? "Pay On Delivered" : "Pay on Outlet";
    await executeOrderPlacement(method, false);
  };

  // Card Payment Gateway Submit
  const handleCardPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawNumber = cardNumber.replace(/\s/g, "");
    if (rawNumber.length < 15) {
      setCardError("Please enter a valid 16-digit credit/debit card number.");
      return;
    }
    if (!cardExpiry || cardExpiry.length < 5) {
      setCardError("Please enter expiry in MM/YY format.");
      return;
    }
    if (!cardCvc || cardCvc.length < 3) {
      setCardError("Please enter 3 or 4 digit CVV/CVC.");
      return;
    }

    setCardError(null);
    setIsProcessingPayment(true);

    try {
      // Simulate payment gateway authorization delay
      await new Promise((resolve) => setTimeout(resolve, 1200));

      const success = await executeOrderPlacement("Card Payment", false, "PAID");
      if (success) {
        setIsCardGatewayModalOpen(false);
        setCardNumber("");
        setCardExpiry("");
        setCardCvc("");
      }
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Bank Transfer Modal Confirm
  const handleBankTransferConfirm = async () => {
    setIsBankDetailsModalOpen(false);
    await executeOrderPlacement("Online Transaction", true);
  };

  const handleFinishOrder = () => {
    setIsReceiptOpen(false);
    router.push("/takeaway&delivery");
  };

  return (
    <div className="w-full min-h-screen py-10 transition-colors duration-300 font-sans bg-white dark:bg-[#0f0d0c] text-slate-800 dark:text-slate-100">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Link
          href="/products"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#E36727] hover:underline"
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Product Menu
        </Link>

        <div className="text-center max-w-xl mx-auto space-y-2">
          <span className="text-[#E36727] text-xs font-extrabold uppercase tracking-widest bg-[#E36727]/10 px-3.5 py-1 rounded-full border border-[#E36727]/20 inline-block">
            Finalize Order
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal uppercase text-slate-900 dark:text-white">
            Review & Place Your Order
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Confirm your item list, pick-up or delivery details, and select your preferred payment option.
          </p>
        </div>

        {/* Global Error Banner */}
        {errorMsg && (
          <div className="max-w-5xl mx-auto p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-circle-exclamation text-base"></i>
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-red-400 hover:text-red-700 cursor-pointer"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Customer Information Form (Left) */}
          <div className="lg:col-span-7 bg-[#FFFBF8] dark:bg-[#1a1614] border border-slate-200 dark:border-white/10 p-6 sm:p-8 rounded-3xl space-y-6 shadow-lg">
            <h2 className="font-serif font-normal uppercase text-xl text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-white/10">
              Customer Information
            </h2>

            <form onSubmit={handlePlaceOrder} className="space-y-4 text-xs">
              {/* Order Fulfillment Mode Selector */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  Order Type / Fulfillment Mode *
                </label>
                <div className="grid grid-cols-2 gap-2.5 p-1 bg-slate-100 dark:bg-[#26201d] rounded-2xl border border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType("takeaway");
                      setIsOutOfRadius(false);
                      if (errorMsg === "You are in out of 6km radius, Delivery unavailable") {
                        setErrorMsg(null);
                      }
                    }}
                    className={`py-3 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${orderType === "takeaway"
                      ? "bg-white dark:bg-[#1a1614] text-[#E36727] shadow-sm border border-[#E36727]/30 ring-1 ring-[#E36727]/20"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    <i className="fa-solid fa-bag-shopping"></i>
                    <span>Takeaway Pick-up</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOrderType("delivery");
                    }}
                    className={`py-3 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${orderType === "delivery"
                      ? "bg-white dark:bg-[#1a1614] text-[#E36727] shadow-sm border border-[#E36727]/30 ring-1 ring-[#E36727]/20"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    <i className="fa-solid fa-motorcycle"></i>
                    <span>Doorstep Delivery (6km)</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kasun Kalhara"
                  className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Email Address <span className="text-[10px] text-slate-500 font-normal lowercase">(for order tracking & receipt)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. kasun@gmail.com"
                  className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="077 123 4567"
                    className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    {orderType === "delivery"
                      ? "Target Delivery Time"
                      : "Desired Pick-up Time"}
                  </label>
                  <select
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-[#E36727] cursor-pointer"
                  >
                    <option value="ASAP (30-40 mins)">ASAP (30-40 mins)</option>
                    <option value="12:30 PM Lunch Slot">12:30 PM Lunch Slot</option>
                    <option value="1:30 PM Lunch Slot">1:30 PM Lunch Slot</option>
                    <option value="7:30 PM Dinner Slot">7:30 PM Dinner Slot</option>
                    <option value="8:30 PM Dinner Slot">8:30 PM Dinner Slot</option>
                  </select>
                </div>
              </div>

              {/* Delivery Address & Map Pinning if delivery */}
              {orderType === "delivery" && (
                <div className="space-y-4 pt-1">
                  {/* Interactive Map Pin Picker */}
                  <MapPinPicker
                    zoneName={verifiedLocation}
                    initialLat={userCoords?.lat}
                    initialLng={userCoords?.lng}
                    onLocationSelect={(formattedAddr, lat, lng, mapsUrl, isEligible, dist, tLevel, tFee) => {
                      setUserCoords({ lat, lng });
                      setDistanceFromHub(dist);
                      setIsOutOfRadius(!isEligible);
                      if (tLevel) {
                        setTransportLevel(tLevel);
                      }
                      if (tFee !== undefined) {
                        setDeliveryFee(tFee);
                      }
                      if (isEligible) {
                        setAddress(formattedAddr);
                        if (errorMsg === "You are in out of 6km radius, Delivery unavailable") {
                          setErrorMsg(null);
                        }
                      } else {
                        setErrorMsg("You are in out of 6km radius, Delivery unavailable");
                      }
                    }}
                  />

                  {/* Out of radius alert banner */}
                  {isOutOfRadius && (
                    <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-2">
                        <i className="fa-solid fa-triangle-exclamation text-base shrink-0"></i>
                        <span>
                          <strong>Notice:</strong> You are in out of 6km radius, Delivery unavailable ({distanceFromHub?.toFixed(1)} km from Catering Hub).
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderType("takeaway");
                          setIsOutOfRadius(false);
                          setErrorMsg(null);
                        }}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[11px] font-bold cursor-pointer transition-all shrink-0 shadow-xs"
                      >
                        Switch to Takeaway
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                      Delivery Address & Doorstep Notes *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Auto-filled by pinning on map above. You may add house number, apartment or gate color..."
                      className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                    ></textarea>
                  </div>
                </div>
              )}

              {/* Special Instructions */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Special Kitchen Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="e.g. Less spicy, extra sauce, call upon arrival..."
                  className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                />
              </div>

              {/* Payment Choice (3 Options) */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Select Payment Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {paymentOptions.map((opt) => (
                    <label
                      key={opt.code}
                      className={`flex items-center gap-2.5 p-3.5 rounded-xl border cursor-pointer transition-all ${paymentMethod === opt.code
                        ? "border-[#E36727] bg-[#E36727]/10 ring-1 ring-[#E36727]"
                        : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#26201d] hover:border-slate-300"
                        }`}
                    >
                      <input
                        type="radio"
                        name="payment-method"
                        value={opt.code}
                        checked={paymentMethod === opt.code}
                        onChange={() => setPaymentMethod(opt.code)}
                        className="accent-[#E36727]"
                      />
                      <i className={`${opt.icon} text-amber-500 text-sm shrink-0`}></i>
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                        {opt.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Place Order CTA Button */}
              {(() => {
                const hasOutOfStockItem = cart.some((item) => item.is_available === false);
                const isSubmitDisabled = cart.length === 0 || submitting || (orderType === "delivery" && isOutOfRadius) || hasOutOfStockItem;

                return (
                  <button
                    type="submit"
                    disabled={isSubmitDisabled}
                    className={`butn-dark font-condensed w-full py-4 text-white font-medium text-[14px] uppercase tracking-[3px] leading-normal rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 ${
                      isSubmitDisabled
                        ? "bg-slate-400 dark:bg-slate-700 opacity-60 cursor-not-allowed pointer-events-none"
                        : "bg-[#aa8453] hover:bg-[#987242] cursor-pointer"
                    }`}
                  >
                    {submitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Placing Your Order in Database...</span>
                      </>
                    ) : hasOutOfStockItem ? (
                      <span>Cannot Place Order (Item Out of Stock)</span>
                    ) : orderType === "delivery" && isOutOfRadius ? (
                      <span>Delivery Unavailable (Out of 6km Radius)</span>
                    ) : (
                      <span>Confirm & Place Order Now</span>
                    )}
                  </button>
                );
              })()}
            </form>
          </div>

          {/* Order Summary Breakdown (Right) */}
          <div className="lg:col-span-5 bg-[#FFFBF8] dark:bg-[#1a1614] border border-amber-500/30 p-6 rounded-3xl space-y-5 shadow-lg portal-card-shadow">
            <div className="pb-3 border-b border-slate-200 dark:border-white/10 flex justify-between items-center">
              <h3 className="font-serif font-normal uppercase text-lg text-slate-900 dark:text-white">
                Order Summary
              </h3>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-[#E36727]/10 text-[#E36727] border border-[#E36727]/20">
                {orderType === "delivery"
                  ? `🛵 Express Delivery (${verifiedLocation})`
                  : "🛍️ Takeaway Pick-up"}
              </span>
            </div>

            {/* Itemized Cart Table */}
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1 text-xs">
              {cart.length === 0 ? (
                <div className="text-center py-6 text-slate-400">
                  Your cart is empty.
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-white/5"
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
                      <div className="text-slate-500 dark:text-slate-400">
                        Qty: {item.qty} × LKR {item.price.toLocaleString()}
                      </div>
                    </div>
                    <div className="font-bold text-[#E36727]">
                      LKR {(item.price * item.qty).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Totals Calculation */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Subtotal:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  LKR {cartSubtotal.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Delivery Fee:</span>
                <div className="text-right">
                  <span
                    className={
                      orderType === "delivery"
                        ? "font-bold text-[#E36727]"
                        : "font-bold text-emerald-500"
                    }
                  >
                    {orderType === "delivery"
                      ? `LKR ${deliveryFee.toLocaleString()}`
                      : "LKR 0 (Free Pick-up)"}
                  </span>
                  {orderType === "delivery" && (
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                      {transportLevel ? <span>{transportLevel}</span> : <span>Transport Level Fee</span>}
                      {distanceFromHub !== null && distanceFromHub !== undefined ? (
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {" "}• {distanceFromHub.toFixed(1)} km real road distance
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex justify-between text-sm font-extrabold pt-2 border-t border-slate-200 dark:border-white/10">
                <span className="text-slate-900 dark:text-white">
                  Grand Total:
                </span>
                <span className="gold-gradient-text text-xl">
                  LKR {grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#26201d] text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed flex items-center gap-2">
              <i className="fa-solid fa-shield-halved text-[#E36727] text-base"></i>
              <span>
                All orders dispatched with hygienic seals from our Handapangoda Hub.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* POPUP MENU MODAL: CHOOSE PAY NOW VS PAY ON OUTLET */}
      {isPaymentTimingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#FFFBF8] dark:bg-[#1a1614] border border-[#E36727]/40 rounded-3xl max-w-md w-full p-6 sm:p-7 text-center space-y-5 shadow-2xl animate-in zoom-in-95 duration-200 relative">
            <button
              onClick={() => setIsPaymentTimingModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white text-lg cursor-pointer"
              aria-label="Close"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>

            <div className="w-14 h-14 bg-[#E36727]/15 text-[#E36727] rounded-full flex items-center justify-center mx-auto text-2xl">
              <i className={paymentMethod === "Card Payment" ? "fa-solid fa-credit-card" : "fa-solid fa-building-columns"}></i>
            </div>

            <div className="space-y-1">
              <h3 className="font-serif text-2xl font-extrabold text-slate-900 dark:text-white">
                Choose Payment Option
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                You selected <strong className="text-[#E36727]">{paymentMethod}</strong> (Total: <span className="font-bold text-slate-900 dark:text-white">LKR {grandTotal.toLocaleString()}</span>).
              </p>
              <p className="text-[11px] text-slate-500">
                Please select how you would like to proceed with your payment:
              </p>
            </div>

            <div className="space-y-3 pt-2 text-left">
              {/* 1. Pay Now Button */}
              <button
                type="button"
                onClick={handlePayNowChoice}
                className="w-full p-4 rounded-2xl bg-gradient-to-r from-[#E36727] to-amber-600 hover:from-amber-600 hover:to-[#E36727] text-white font-bold shadow-lg transition-all cursor-pointer flex items-center justify-between group transform hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-lg shrink-0">
                    <i className="fa-solid fa-bolt"></i>
                  </div>
                  <div>
                    <div className="text-sm font-extrabold uppercase tracking-wide">
                      1. Pay Now
                    </div>
                    <div className="text-[11px] font-normal text-white/90">
                      {paymentMethod === "Card Payment"
                        ? "Open secure card payment gateway directly"
                        : "View Catering By Ahasgawwa bank details to transfer"}
                    </div>
                  </div>
                </div>
                <i className="fa-solid fa-chevron-right text-sm opacity-80 group-hover:opacity-100 group-hover:translate-x-1 transition-all shrink-0"></i>
              </button>

              {/* 2. Pay on Outlet / Pay On Delivered Button */}
              <button
                type="button"
                disabled={submitting}
                onClick={handlePayOnOutletChoice}
                className="w-full p-4 rounded-2xl bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 hover:border-[#E36727] text-slate-800 dark:text-white font-bold transition-all cursor-pointer flex items-center justify-between group transform hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-white/5 flex items-center justify-center text-lg text-[#E36727] shrink-0">
                    <i className={orderType === "delivery" ? "fa-solid fa-motorcycle" : "fa-solid fa-store"}></i>
                  </div>
                  <div>
                    <div className="text-sm font-extrabold uppercase tracking-wide">
                      {orderType === "delivery" ? "2. Pay On Delivered" : "2. Pay on Outlet"}
                    </div>
                    <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {orderType === "delivery"
                        ? "Confirm order now and settle payment upon doorstep delivery"
                        : "Confirm order now and settle payment at the outlet counter"}
                    </div>
                  </div>
                </div>
                <i className="fa-solid fa-chevron-right text-sm text-slate-400 group-hover:text-[#E36727] group-hover:translate-x-1 transition-all shrink-0"></i>
              </button>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setIsPaymentTimingModalOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer"
              >
                Cancel & Edit Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CARD PAYMENT GATEWAY DIRECT MODAL */}
      {isCardGatewayModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#FFFBF8] dark:bg-[#1a1614] border border-[#E36727]/40 rounded-3xl max-w-md w-full p-6 sm:p-7 relative shadow-2xl animate-in zoom-in-95 duration-200 space-y-4">
            <button
              onClick={() => {
                if (!isProcessingPayment) {
                  setIsCardGatewayModalOpen(false);
                }
              }}
              disabled={isProcessingPayment}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white text-lg cursor-pointer"
              aria-label="Close"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center text-xl shrink-0">
                <i className="fa-solid fa-lock"></i>
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                  Ahas Gawwa Payment Gateway
                </h3>
                <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <i className="fa-solid fa-shield-check"></i> 256-Bit SSL Encrypted
                </span>
              </div>
            </div>

            {/* Payment Amount Card */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#26201d] border border-amber-500/30 text-center space-y-1">
              <div className="text-[10px] uppercase font-bold text-slate-500">
                Total Amount Payable
              </div>
              <div className="text-2xl sm:text-3xl font-serif font-extrabold gold-gradient-text">
                LKR {grandTotal.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2 pt-1">
                <span>Accepted:</span>
                <i className="fa-brands fa-cc-visa text-blue-600 text-base"></i>
                <i className="fa-brands fa-cc-mastercard text-red-500 text-base"></i>
                <i className="fa-brands fa-cc-amex text-blue-400 text-base"></i>
              </div>
            </div>

            {cardError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                <i className="fa-solid fa-circle-exclamation text-sm shrink-0"></i>
                <span>{cardError}</span>
              </div>
            )}

            <form onSubmit={handleCardPaymentSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Cardholder Name *
                </label>
                <input
                  type="text"
                  required
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="Name as printed on card"
                  className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#E36727]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Card Number *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={handleCardNumberChange}
                    placeholder="4532 0000 0000 0000"
                    maxLength={19}
                    className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-2.5 pr-10 text-slate-900 dark:text-white font-mono font-medium focus:outline-none focus:border-[#E36727]"
                  />
                  <i className="fa-solid fa-credit-card absolute right-3 top-3 text-slate-400"></i>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="text"
                    required
                    value={cardExpiry}
                    onChange={handleCardExpiryChange}
                    placeholder="MM/YY"
                    maxLength={5}
                    className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono font-medium focus:outline-none focus:border-[#E36727]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    CVV / CVC *
                  </label>
                  <input
                    type="password"
                    required
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="123"
                    maxLength={4}
                    className="w-full bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono font-medium focus:outline-none focus:border-[#E36727]"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={isProcessingPayment}
                  className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-2 transform hover:scale-[1.01]"
                >
                  {isProcessingPayment ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Authorizing Payment with Bank...</span>
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-lock"></i>
                      <span>Pay LKR {grandTotal.toLocaleString()} & Confirm Order</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isProcessingPayment}
                  onClick={() => setIsCardGatewayModalOpen(false)}
                  className="w-full py-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold text-xs cursor-pointer"
                >
                  Cancel & Back
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BANK DETAILS MODAL (FOR ONLINE TRANSACTION) */}
      {isBankDetailsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#FFFBF8] dark:bg-[#1a1614] border border-[#E36727]/40 rounded-3xl max-w-md w-full p-6 sm:p-7 relative shadow-2xl animate-in zoom-in-95 duration-200 space-y-4">
            <button
              onClick={() => setIsBankDetailsModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white text-lg cursor-pointer"
              aria-label="Close"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center text-xl shrink-0">
                <i className="fa-solid fa-building-columns"></i>
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                  Catering By Ahasgawwa
                </h3>
                <span className="text-[10px] text-[#E36727] font-bold uppercase tracking-wider">
                  Bank Transfer Details
                </span>
              </div>
            </div>

            {/* Total Amount to Transfer */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#26201d] border border-amber-500/30 text-center">
              <div className="text-[10px] uppercase font-bold text-slate-500">
                Total Amount to Transfer
              </div>
              <div className="text-2xl sm:text-3xl font-serif font-extrabold gold-gradient-text">
                LKR {grandTotal.toLocaleString()}
              </div>
            </div>

            {/* Bank Info Table */}
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 space-y-2.5 text-xs text-left">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-white/10">
                <span className="text-slate-500">Bank Name:</span>
                <span className="font-bold text-slate-900 dark:text-white">Bank of Ceylon (BOC)</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-white/10">
                <span className="text-slate-500">Account Name:</span>
                <span className="font-bold text-slate-900 dark:text-white">Catering By Ahasgawwa</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-white/10">
                <span className="text-slate-500">Branch:</span>
                <span className="font-bold text-slate-900 dark:text-white">Battaramulla</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Account Number:</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-extrabold text-sm text-[#E36727] bg-[#E36727]/10 px-2 py-0.5 rounded">
                    8821-0092-1104
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="text-[11px] px-2 py-1 rounded-lg bg-slate-200 dark:bg-white/10 hover:bg-[#E36727] hover:text-white transition-all cursor-pointer font-bold"
                    title="Copy account number"
                  >
                    {isAccCopied ? (
                      <span className="text-emerald-500 dark:text-emerald-400 flex items-center gap-1">
                        <i className="fa-solid fa-check"></i> Copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <i className="fa-solid fa-copy"></i> Copy
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Clear Payment Slip Requirement Alert */}
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs text-left space-y-1">
              <div className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[11px] text-[#E36727]">
                <i className="fa-solid fa-triangle-exclamation"></i>
                <span>Important: Payment Slip Required</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Please complete the transfer using the bank details above. <strong>You need to take a screenshot or photo of your payment slip / transfer confirmation receipt for order verification.</strong> You will be provided a direct &apos;Send payment slip&apos; button right after placing the order.
              </p>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleBankTransferConfirm}
                className="w-full py-3.5 bg-gradient-to-r from-[#E36727] to-amber-600 hover:from-amber-600 hover:to-[#E36727] text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-2 transform hover:scale-[1.01]"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Recording Order...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-circle-check"></i>
                    <span>I Have Transferred / Confirm Order</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsBankDetailsModalOpen(false)}
                className="w-full py-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDER RECEIPT CONFIRMATION MODAL */}
      {isReceiptOpen && receiptDetails && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#FFFBF8] dark:bg-[#1a1614] border border-[#E36727]/40 rounded-3xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 bg-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center mx-auto text-2xl">
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <h3 className="font-serif text-2xl font-extrabold text-slate-900 dark:text-white">
              Order Placed Successfully!
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your order is recorded in our system and kitchen staff has been notified.
            </p>

            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-[#26201d] text-xs text-left space-y-2 border border-slate-200 dark:border-white/10">
              <div className="flex justify-between items-center text-slate-500 pb-1.5 border-b border-slate-200 dark:border-white/10">
                <span className="font-bold">Order Reference:</span>
                <span className="font-mono font-extrabold text-sm text-[#E36727] bg-[#E36727]/10 px-2 py-0.5 rounded">
                  {receiptDetails.orderId}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Customer:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {receiptDetails.custName} ({receiptDetails.custPhone})
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Mode:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {receiptDetails.mode}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Time Slot:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {receiptDetails.time}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Payment:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {receiptDetails.payment}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 pt-1.5 border-t border-slate-200 dark:border-white/10 font-bold">
                <span>Total Amount:</span>
                <span className="text-[#E36727] text-sm">
                  LKR {receiptDetails.total.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Payment Slip Submission Prompt if Online Transaction */}
            {receiptDetails.requiresSlip && (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 text-left space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-[11px]">
                  <i className="fa-solid fa-paperclip text-emerald-500"></i>
                  <span>Please Submit Your Payment Slip</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Click the button below to send your bank transfer slip to our WhatsApp confirmation team.
                </p>
              </div>
            )}

            <div className="space-y-2 pt-2">
              {/* Send Payment Slip Button */}
              {receiptDetails.requiresSlip && (
                <a
                  href={`https://wa.me/94742013332?text=${encodeURIComponent(
                    `Hello Catering By Ahasgawwa, here is the payment slip for my order #${receiptDetails.orderId} (Amount: LKR ${receiptDetails.total.toLocaleString()}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider rounded-2xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-2 border border-emerald-500/30"
                >
                  <i className="fa-brands fa-whatsapp text-base"></i>
                  <span>Send Payment Slip</span>
                </a>
              )}

              {/* Track Order Status Live */}
              <Link
                href={`/orders/track?ref=${receiptDetails.orderId}`}
                className="w-full py-3 bg-[#E36727] text-white font-bold text-xs uppercase tracking-wider rounded-2xl shadow-md cursor-pointer hover:bg-amber-600 transition-all flex items-center justify-center gap-2"
              >
                <i className="fa-solid fa-radar"></i>
                <span>Track Order Status Live</span>
              </Link>

              {/* Back to Restaurant Menu */}
              <button
                onClick={handleFinishOrder}
                className="w-full py-2.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-2xl hover:bg-slate-300 dark:hover:bg-slate-700 transition-all cursor-pointer"
              >
                Back to Restaurant Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}