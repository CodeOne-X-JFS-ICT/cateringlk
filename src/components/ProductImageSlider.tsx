"use client";

import React, { useState, useRef, useEffect } from "react";
import { getProductImageUrl } from "@/lib/imageHelper";

export interface ProductImageSliderProps {
  dishName: string;
  portionLabel?: string;
  platedImage?: string | null;
  takeawayImage?: string | null;
  deliveryImage?: string | null;
  className?: string;
  autoPlayInterval?: number;
  isOutOfStock?: boolean;
}

export default function ProductImageSlider({
  dishName,
  portionLabel,
  platedImage,
  takeawayImage,
  deliveryImage,
  className = "relative h-48 overflow-hidden",
  autoPlayInterval = 3000,
  isOutOfStock = false,
}: ProductImageSliderProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const touchStartX = useRef<number | null>(null);

  const slides = [
    {
      id: "plated",
      title: "Plated Dish",
      tag: "🍽️ Plated Meal",
      src: getProductImageUrl(platedImage),
      fallback: "http://localhost:5050/productimg/default-food.svg",
      description: `${dishName} ${portionLabel ? `(${portionLabel})` : ""} freshly prepared`,
    },
    {
      id: "takeaway",
      title: "Takeaway Pack",
      tag: "🛍️ Takeaway Pack",
      src: getProductImageUrl(takeawayImage || "/productimg/takeaway-pack.svg"),
      fallback: "http://localhost:5050/productimg/takeaway-pack.svg",
      description: "Counter pick-up container packaging",
    },
    {
      id: "delivery",
      title: "Delivery Box",
      tag: "📦 Delivery Box",
      src: getProductImageUrl(deliveryImage || "/productimg/delivery-box.svg"),
      fallback: "http://localhost:5050/productimg/delivery-box.svg",
      description: "6km express insulated delivery box",
    },
  ];

  // Auto-advance slider every 3 seconds
  useEffect(() => {
    if (isHovered || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, autoPlayInterval);

    return () => clearInterval(timer);
  }, [isHovered, activeIndex, slides.length, autoPlayInterval]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  };

  const goToSlide = (idx: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveIndex(idx);
  };

  // Mobile swipe support
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        // Swiped left -> next
        setActiveIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
      } else {
        // Swiped right -> prev
        setActiveIndex((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
      }
    }
    touchStartX.current = null;
  };

  const currentSlide = slides[activeIndex];

  return (
    <div
      className="relative group/slider select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Viewport & Image Display */}
      <div
        className={`${className} bg-slate-900`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <img
          key={`${portionLabel}-${currentSlide.id}-${currentSlide.src}`}
          src={currentSlide.src}
          alt={`${dishName} - ${currentSlide.title}`}
          onError={(e) => {
            e.currentTarget.src = currentSlide.fallback;
          }}
          className={`w-full h-full object-cover transition-transform duration-500 hover:scale-105 animate-in fade-in duration-300 ${
            isOutOfStock ? "grayscale-60 contrast-90 opacity-80" : ""
          }`}
        />

        {/* Out of Stock Overlay */}
        {isOutOfStock && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center z-20 pointer-events-none gap-1.5 p-4 text-center">
            <span className="bg-rose-600 text-white px-3.5 py-1.5 rounded-full font-black text-xs uppercase tracking-widest shadow-2xl border border-white/20 flex items-center gap-1.5 animate-in zoom-in-95 duration-200">
              <i className="fa-solid fa-ban text-[11px]"></i>
              <span>Out of Stock</span>
            </span>
            <span className="text-[11px] text-white/90 font-semibold drop-shadow">
              Temporarily unavailable for order
            </span>
          </div>
        )}

        {/* Top Gradient Overlay */}
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/70 via-black/20 to-transparent pointer-events-none" />

        {/* Bottom Gradient Overlay */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />

        {/* Top Left: Portion Size Badge */}
        {portionLabel && (
          <span className="absolute top-3 left-3 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-extrabold text-amber-400 border border-amber-400/20 shadow-sm z-10">
            {portionLabel}
          </span>
        )}

        {/* Top Right: Slide Counter Badge */}
        <span className="absolute top-3 right-3 bg-black/70 backdrop-blur-md px-2 py-0.5 rounded-full text-[10px] font-bold text-white/90 border border-white/10 z-10">
          {activeIndex + 1} / {slides.length}
        </span>

        {/* Left Navigation Chevron Button */}
        <button
          type="button"
          onClick={handlePrev}
          title="Previous variation"
          aria-label="Previous variation image"
          className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/50 hover:bg-black/85 backdrop-blur-md text-white border border-white/20 flex items-center justify-center text-xs opacity-80 sm:opacity-0 sm:group-hover/slider:opacity-100 transition-all cursor-pointer shadow-md z-20 hover:scale-110 active:scale-95"
        >
          <i className="fa-solid fa-chevron-left text-[11px]"></i>
        </button>

        {/* Right Navigation Chevron Button */}
        <button
          type="button"
          onClick={handleNext}
          title="Next variation"
          aria-label="Next variation image"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/50 hover:bg-black/85 backdrop-blur-md text-white border border-white/20 flex items-center justify-center text-xs opacity-80 sm:opacity-0 sm:group-hover/slider:opacity-100 transition-all cursor-pointer shadow-md z-20 hover:scale-110 active:scale-95"
        >
          <i className="fa-solid fa-chevron-right text-[11px]"></i>
        </button>

        {/* Bottom Left: Current Variation Badge */}
        <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5">
          <span className="bg-black/75 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-white/15 shadow-sm">
            {currentSlide.tag}
          </span>
        </div>

        {/* Bottom Right: Slide Dots */}
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={(e) => goToSlide(idx, e)}
              title={`View ${slide.title}`}
              aria-label={`Go to slide ${idx + 1}`}
              className={`transition-all rounded-full cursor-pointer ${
                activeIndex === idx
                  ? "w-4 h-1.5 bg-[#E36727] shadow-sm shadow-[#E36727]/60"
                  : "w-1.5 h-1.5 bg-white/50 hover:bg-white"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

