"use client";

import React, { useEffect, useState, useCallback } from "react";
import { apiGet, apiPost, apiPut, apiDelete, apiUpload } from "@/lib/apiClient";
import Modal from "@/components/admin/Modal";
import { getProductImageUrl } from "@/lib/imageHelper";

type ActiveTab = "products" | "tiers" | "addons";

export default function MenuPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("products");

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-xl sm:text-2xl font-serif font-extrabold text-slate-900 dark:text-white">Menu Catalog</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Manage takeaway products and catering options.</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 overflow-x-auto no-scrollbar max-w-full w-full sm:w-fit">
        {([
          { key: "products", label: "Takeaway Menu", icon: "fa-burger" },
          { key: "tiers", label: "Catering Tiers (Menus)", icon: "fa-layer-group" },
          { key: "addons", label: "Additional Charge Items & Policies", icon: "fa-plate-wheat" },
        ] as { key: ActiveTab; label: string; icon: string }[]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${activeTab === tab.key ? "bg-[#E36727] text-white shadow-md" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"}`}
          >
            <i className={`fa-solid ${tab.icon} text-xs`}></i>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "products" && <ProductsTab />}
      {activeTab === "tiers" && <TiersTab />}
      {activeTab === "addons" && <AddonsTab />}
    </div>
  );
}

/* ─── Products Tab ─────────────────────────── */
type ImageVariationTab = "plated" | "takeaway" | "delivery";

const VARIATION_CONFIG: Record<
  ImageVariationTab,
  {
    title: string;
    slideNum: string;
    icon: string;
    badge: string;
    desc: string;
    defaultFallback: string;
    fieldName: "image_url" | "takeaway_image_url" | "delivery_image_url";
  }
> = {
  plated: {
    title: "Plated Meal",
    slideNum: "Slide 1 of 3",
    icon: "fa-utensils",
    badge: "🍽️ Plated Dish",
    desc: "Freshly prepared food presentation for this portion.",
    defaultFallback: "http://localhost:5050/productimg/default-food.svg",
    fieldName: "image_url",
  },
  takeaway: {
    title: "Takeaway Pack",
    slideNum: "Slide 2 of 3",
    icon: "fa-bag-shopping",
    badge: "🛍️ Takeaway Packaging",
    desc: "Counter pick-up container / packet packaging photo.",
    defaultFallback: "http://localhost:5050/productimg/takeaway-pack.svg",
    fieldName: "takeaway_image_url",
  },
  delivery: {
    title: "Delivery Box",
    slideNum: "Slide 3 of 3",
    icon: "fa-box",
    badge: "📦 Delivery Packaging",
    desc: "Insulated 6km courier thermal delivery box photo.",
    defaultFallback: "http://localhost:5050/productimg/delivery-box.svg",
    fieldName: "delivery_image_url",
  },
};

function ProductsTab() {
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [toggling, setToggling] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    category_id: "",
    portion_label: "",
    image_url: "",
    takeaway_image_url: "",
    delivery_image_url: "",
    is_available: true,
    sync_all_portions: true,
  });

  // 3-Variation real image upload states
  const [activeImageTab, setActiveImageTab] = useState<ImageVariationTab>("plated");
  const [stagedFiles, setStagedFiles] = useState<{
    plated: File | null;
    takeaway: File | null;
    delivery: File | null;
  }>({ plated: null, takeaway: null, delivery: null });
  const [previews, setPreviews] = useState<{
    plated: string | null;
    takeaway: string | null;
    delivery: string | null;
  }>({ plated: null, takeaway: null, delivery: null });
  const [isDraggingVar, setIsDraggingVar] = useState<ImageVariationTab | null>(null);
  const [showUrlInputs, setShowUrlInputs] = useState<{
    plated: boolean;
    takeaway: boolean;
    delivery: boolean;
  }>({ plated: false, takeaway: false, delivery: false });

  // Dedicated Description Edit Modal state
  const [descModalProduct, setDescModalProduct] = useState<any | null>(null);
  const [descText, setDescText] = useState("");
  const [syncAllPortions, setSyncAllPortions] = useState(true);
  const [descSaving, setDescSaving] = useState(false);
  const [descSuccess, setDescSuccess] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [catJson, prodJson] = await Promise.all([
        apiGet("/admin/products/categories"),
        apiGet("/admin/products?limit=100"),
      ]);
      setCategories(catJson.data || []);
      setProducts(prodJson.data || []);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleVariationFileSelect = (tab: ImageVariationTab, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert("File is too large. Maximum image size is 10MB.");
      return;
    }
    setStagedFiles((prev) => ({ ...prev, [tab]: file }));
    setPreviews((prev) => ({ ...prev, [tab]: URL.createObjectURL(file) }));
  };

  const handleVariationDrop = (tab: ImageVariationTab, e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingVar(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please upload a valid image file (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert("File is too large. Maximum image size is 10MB.");
      return;
    }
    setStagedFiles((prev) => ({ ...prev, [tab]: file }));
    setPreviews((prev) => ({ ...prev, [tab]: URL.createObjectURL(file) }));
  };

  const handleRemoveVariationImage = (tab: ImageVariationTab) => {
    setStagedFiles((prev) => ({ ...prev, [tab]: null }));
    if (tab === "plated") {
      setPreviews((prev) => ({ ...prev, plated: null }));
      setForm((prev) => ({ ...prev, image_url: "" }));
    } else if (tab === "takeaway") {
      setPreviews((prev) => ({ ...prev, takeaway: "http://localhost:5050/productimg/takeaway-pack.svg" }));
      setForm((prev) => ({ ...prev, takeaway_image_url: "/productimg/takeaway-pack.svg" }));
    } else {
      setPreviews((prev) => ({ ...prev, delivery: "http://localhost:5050/productimg/delivery-box.svg" }));
      setForm((prev) => ({ ...prev, delivery_image_url: "/productimg/delivery-box.svg" }));
    }
  };

  const openCreate = () => {
    setEditing(null);
    setStagedFiles({ plated: null, takeaway: null, delivery: null });
    setPreviews({
      plated: null,
      takeaway: "http://localhost:5050/productimg/takeaway-pack.svg",
      delivery: "http://localhost:5050/productimg/delivery-box.svg",
    });
    setActiveImageTab("plated");
    setShowUrlInputs({ plated: false, takeaway: false, delivery: false });
    setForm({
      name: "",
      description: "",
      price: "",
      category_id: "",
      portion_label: "",
      image_url: "",
      takeaway_image_url: "/productimg/takeaway-pack.svg",
      delivery_image_url: "/productimg/delivery-box.svg",
      is_available: true,
      sync_all_portions: true,
    });
    setShowModal(true);
  };

  const openEdit = (p: any) => {
    setEditing(p);
    setStagedFiles({ plated: null, takeaway: null, delivery: null });
    const platedPrev = p.image_url ? getProductImageUrl(p.image_url) : null;
    const takeawayPrev = p.takeaway_image_url ? getProductImageUrl(p.takeaway_image_url) : "http://localhost:5050/productimg/takeaway-pack.svg";
    const deliveryPrev = p.delivery_image_url ? getProductImageUrl(p.delivery_image_url) : "http://localhost:5050/productimg/delivery-box.svg";

    setPreviews({
      plated: platedPrev,
      takeaway: takeawayPrev,
      delivery: deliveryPrev,
    });
    setActiveImageTab("plated");
    setShowUrlInputs({ plated: false, takeaway: false, delivery: false });
    setForm({
      name: p.name,
      description: p.description || "",
      price: p.price,
      category_id: p.category_id,
      portion_label: p.portion_label || "",
      image_url: p.image_url || "",
      takeaway_image_url: p.takeaway_image_url || "/productimg/takeaway-pack.svg",
      delivery_image_url: p.delivery_image_url || "/productimg/delivery-box.svg",
      is_available: p.is_available,
      sync_all_portions: true,
    });
    setShowModal(true);
  };

  const openDescModal = (p: any) => {
    setDescModalProduct(p);
    setDescText(p.description || "");
    setSyncAllPortions(true);
    setDescSuccess(null);
  };

  const handleDescSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descModalProduct) return;
    setDescSaving(true);
    try {
      const newDesc = descText.trim();
      await apiPut(`/admin/products/${descModalProduct.id}`, {
        description: newDesc,
        sync_all_portions: syncAllPortions,
      });

      // Update in local FE state immediately
      setProducts((prev) =>
        prev.map((item) => {
          if (syncAllPortions) {
            if (item.name === descModalProduct.name && item.category_id === descModalProduct.category_id) {
              return { ...item, description: newDesc };
            }
          } else if (item.id === descModalProduct.id) {
            return { ...item, description: newDesc };
          }
          return item;
        })
      );

      setDescSuccess("Description updated in database!");
      setTimeout(() => {
        setDescModalProduct(null);
        setDescSuccess(null);
      }, 700);
      fetchData();
    } catch (e: any) {
      alert(e.message || "Failed to update description");
    } finally {
      setDescSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let finalImageUrl = form.image_url ? form.image_url.trim() : null;
      let finalTakeawayUrl = form.takeaway_image_url ? form.takeaway_image_url.trim() : "/productimg/takeaway-pack.svg";
      let finalDeliveryUrl = form.delivery_image_url ? form.delivery_image_url.trim() : "/productimg/delivery-box.svg";

      // 1. Upload plated meal photo if staged
      if (stagedFiles.plated) {
        const formData = new FormData();
        formData.append("image", stagedFiles.plated);
        formData.append("name", form.name);
        if (form.category_id) {
          formData.append("category_id", form.category_id.toString());
        }
        const uploadRes = await apiUpload("/admin/products/upload-image", formData);
        if (uploadRes && uploadRes.data && uploadRes.data.image_url) {
          finalImageUrl = uploadRes.data.image_url;
        }
      } else if (!previews.plated) {
        finalImageUrl = null;
      }

      // 2. Upload takeaway packaging photo if staged
      if (stagedFiles.takeaway) {
        const formData = new FormData();
        formData.append("image", stagedFiles.takeaway);
        formData.append("name", `${form.name}-takeaway`);
        if (form.category_id) {
          formData.append("category_id", form.category_id.toString());
        }
        const uploadRes = await apiUpload("/admin/products/upload-image", formData);
        if (uploadRes && uploadRes.data && uploadRes.data.image_url) {
          finalTakeawayUrl = uploadRes.data.image_url;
        }
      }

      // 3. Upload delivery box photo if staged
      if (stagedFiles.delivery) {
        const formData = new FormData();
        formData.append("image", stagedFiles.delivery);
        formData.append("name", `${form.name}-delivery`);
        if (form.category_id) {
          formData.append("category_id", form.category_id.toString());
        }
        const uploadRes = await apiUpload("/admin/products/upload-image", formData);
        if (uploadRes && uploadRes.data && uploadRes.data.image_url) {
          finalDeliveryUrl = uploadRes.data.image_url;
        }
      }

      const payload = {
        name: form.name.trim(),
        description: form.description ? form.description.trim() : null,
        price: parseFloat(form.price),
        category_id: parseInt(form.category_id, 10),
        portion_label: form.portion_label ? form.portion_label.trim() : null,
        image_url: finalImageUrl,
        takeaway_image_url: finalTakeawayUrl,
        delivery_image_url: finalDeliveryUrl,
        is_available: form.is_available,
        sync_all_portions: Boolean(form.sync_all_portions),
      };

      if (editing) await apiPut(`/admin/products/${editing.id}`, payload);
      else await apiPost("/admin/products", payload);

      setShowModal(false);
      setStagedFiles({ plated: null, takeaway: null, delivery: null });
      fetchData();
    } catch (e: any) {
      alert(e.message || "Failed to save product");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAvailable = async (p: any, syncAll = false) => {
    setToggling(p.id);
    try {
      const newStatus = !p.is_available;
      await apiPut(`/admin/products/${p.id}`, {
        is_available: newStatus,
        sync_all_portions: syncAll,
      });

      // Update in local FE state immediately for instant feedback
      setProducts((prev) =>
        prev.map((item) => {
          if (syncAll && item.name === p.name && item.category_id === p.category_id) {
            return { ...item, is_available: newStatus };
          }
          if (item.id === p.id) {
            return { ...item, is_available: newStatus };
          }
          return item;
        })
      );
      fetchData();
    } catch (e: any) {
      alert(e.message || "Failed to toggle stock status");
    } finally {
      setToggling(null);
    }
  };

  if (loading) return <div className="flex justify-center py-24"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#E36727]"></div></div>;

  const filteredProducts = products.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q) ||
      p.portion_label?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        {/* Search input */}
        <div className="relative flex-1 max-w-md">
          <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products by name, portion or description..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:border-[#E36727] text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
        </div>

        <button onClick={openCreate} className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#E36727] hover:bg-amber-600 text-white rounded-xl font-bold text-sm transition-all shadow-md cursor-pointer transform hover:scale-105 active:scale-95 shrink-0">
          <i className="fa-solid fa-plus"></i> Add Product
        </button>
      </div>

      {/* Products by Category */}
      {categories.map((cat) => {
        const catProducts = filteredProducts.filter((p) => p.category_id === cat.id);
        if (catProducts.length === 0) return null;
        return (
          <div key={cat.id} className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm sm:text-base">
                <span>{cat.emoji || "🍽️"}</span>
                <span>{cat.name}</span>
                <span className="text-xs font-normal text-slate-400">({catProducts.length})</span>
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {catProducts.map((p) => {
                const isInStock = p.is_available !== false;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 py-3.5 sm:py-4 transition-colors ${
                      isInStock
                        ? "hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        : "bg-rose-50/20 dark:bg-rose-950/10 hover:bg-rose-50/30 dark:hover:bg-rose-950/20"
                    }`}
                  >
                    <div className="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0">
                      {p.image_url ? (
                        <div className="relative shrink-0">
                          <img
                            src={getProductImageUrl(p.image_url)}
                            alt={p.name}
                            onError={(e) => {
                              e.currentTarget.src = "http://localhost:5050/productimg/default-food.svg";
                            }}
                            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 border transition-all ${
                              isInStock
                                ? "border-slate-200/60 dark:border-slate-700/60"
                                : "border-rose-400/50 grayscale-60 opacity-70"
                            }`}
                          />
                          {!isInStock && (
                            <span
                              className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 rounded-full border-2 border-white dark:border-slate-900 shadow-xs flex items-center justify-center text-[7px] text-white font-black"
                              title="Out of Stock"
                            >
                              ✕
                            </span>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-sm sm:text-base font-bold ${
                            isInStock
                              ? "bg-amber-500/10 text-[#E36727]"
                              : "bg-rose-500/10 text-rose-500"
                          }`}
                        >
                          <i className="fa-solid fa-bowl-food"></i>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <p
                            className={`font-bold text-xs sm:text-sm ${
                              isInStock
                                ? "text-slate-900 dark:text-white"
                                : "text-slate-600 dark:text-slate-400 line-through"
                            }`}
                          >
                            {p.name}
                          </p>
                          {p.portion_label && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/10 text-[#E36727] border border-amber-500/20">
                              {p.portion_label}
                            </span>
                          )}
                          {!isInStock && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                              Out of Stock
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 sm:mt-1 leading-relaxed">
                          {p.description ? (
                            p.description
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 italic">No description set</span>
                          )}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">3 Slides:</span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50" title="Plated dish photo">
                            🍽️ Plated
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50" title="Takeaway counter packaging photo">
                            🛍️ Takeaway
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50" title="6km express delivery box photo">
                            📦 Delivery Box
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/60">
                      <p className="font-extrabold text-[#E36727] text-xs sm:text-sm whitespace-nowrap">Rs. {Number(p.price).toLocaleString()}</p>
                      
                      {/* Option to change description */}
                      <button
                        type="button"
                        onClick={() => openDescModal(p)}
                        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold text-[#E36727] bg-[#E36727]/10 hover:bg-[#E36727]/20 border border-[#E36727]/25 transition-all cursor-pointer whitespace-nowrap active:scale-95"
                        title="Change description"
                      >
                        <i className="fa-solid fa-align-left text-xs"></i>
                        <span>Description</span>
                      </button>

                      {/* In Stock / Out of Stock Interactive Controls */}
                      <div className="flex items-center gap-1">
                        <button
                          disabled={toggling === p.id}
                          onClick={() => toggleAvailable(p, false)}
                          title={isInStock ? "Currently In Stock. Click to mark this portion Out of Stock." : "Currently Out of Stock. Click to mark In Stock."}
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 shadow-2xs active:scale-95 border ${
                            isInStock
                              ? "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30"
                              : "text-rose-700 dark:text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30"
                          }`}
                        >
                          {toggling === p.id ? (
                            <>
                              <i className="fa-solid fa-spinner fa-spin text-[10px]"></i>
                              <span>Updating...</span>
                            </>
                          ) : isInStock ? (
                            <>
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              <span>In Stock</span>
                            </>
                          ) : (
                            <>
                              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                              <span>Out of Stock</span>
                            </>
                          )}
                        </button>

                        {/* Quick action: Sync availability to all portions of this dish */}
                        <button
                          type="button"
                          disabled={toggling === p.id}
                          onClick={() => toggleAvailable(p, true)}
                          title={`Toggle In/Out of Stock for ALL portions of "${p.name}"`}
                          className="w-7 h-7 rounded-xl flex items-center justify-center text-[10px] font-bold text-slate-400 hover:text-[#E36727] hover:bg-amber-500/10 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
                        >
                          <i className="fa-solid fa-arrows-rotate text-[10px]"></i>
                        </button>
                      </div>

                      <button
                        onClick={() => openEdit(p)}
                        title="Edit Product Details"
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold text-slate-400 hover:text-[#E36727] hover:bg-amber-500/10 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Dedicated Change Description Modal */}
      <Modal
        isOpen={!!descModalProduct}
        onClose={() => setDescModalProduct(null)}
        title="Change Product Description"
      >
        {descModalProduct && (
          <form onSubmit={handleDescSave} className="space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              {descModalProduct.image_url ? (
                <img
                  src={getProductImageUrl(descModalProduct.image_url)}
                  alt={descModalProduct.name}
                  onError={(e) => {
                    e.currentTarget.src = "http://localhost:5050/productimg/default-food.svg";
                  }}
                  className="w-12 h-12 rounded-xl object-cover"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-[#E36727] flex items-center justify-center text-lg font-bold">
                  <i className="fa-solid fa-burger"></i>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-slate-900 dark:text-white truncate">
                  {descModalProduct.name}
                </h4>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Portion: <strong className="text-slate-700 dark:text-slate-300">{descModalProduct.portion_label || "Regular"}</strong>
                  </span>
                  <span className="text-xs text-[#E36727] font-bold">
                    Rs. {Number(descModalProduct.price).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Product Description
              </label>
              <textarea
                rows={4}
                value={descText}
                onChange={(e) => setDescText(e.target.value)}
                placeholder="Enter delicious description, key ingredients, preparation style, or inclusions..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors resize-none leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                This description is displayed on both the takeaway menu page and the customer ordering catalog.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncAllPortions}
                  onChange={(e) => setSyncAllPortions(e.target.checked)}
                  className="mt-0.5 rounded text-[#E36727] focus:ring-[#E36727] w-4 h-4 cursor-pointer"
                />
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-bold">Sync across all portions of &quot;{descModalProduct.name}&quot;</span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically update Regular, Double, Large, and other portion sizes of this dish in the database.
                  </p>
                </div>
              </label>
            </div>

            {descSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                <i className="fa-solid fa-circle-check"></i>
                {descSuccess}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDescModalProduct(null)}
                className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={descSaving}
                className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all disabled:opacity-60 cursor-pointer shadow-md"
              >
                {descSaving ? "Saving to Database..." : "Update Description"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Main Add / Edit Product Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? "Edit Product" : "Add Product"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="Product name" />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Category</label>
            <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors cursor-pointer">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors resize-none text-slate-900 dark:text-white placeholder:text-slate-400"
              placeholder="e.g. Chicken Mixed, Chicken Piece, Egg, Chopsuey, Gravy, Ketchup and Chili Paste"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Price (Rs.)</label>
              <input required type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="0.00" />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Portion Label</label>
              <input value={form.portion_label} onChange={(e) => setForm({ ...form, portion_label: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="e.g. Per Packet" />
            </div>
          </div>
          {/* 3-Variation Image Slider Showcase */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">
                  Portion Image Variations (3-Slide Showcase)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Upload real images for each variation shown in the 3-image portion slider.
                </p>
              </div>
              <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                PNG, JPG, WEBP (Max 10MB)
              </span>
            </div>

            {/* Variation Switcher Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
              {(["plated", "takeaway", "delivery"] as ImageVariationTab[]).map((tabKey) => {
                const cfg = VARIATION_CONFIG[tabKey];
                const isActive = activeImageTab === tabKey;
                const isStaged = !!stagedFiles[tabKey];
                const hasPreview = !!previews[tabKey];

                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveImageTab(tabKey)}
                    className={`flex flex-col items-center justify-center py-2 px-2 rounded-xl text-center transition-all cursor-pointer relative ${
                      isActive
                        ? "bg-white dark:bg-slate-900 text-[#E36727] shadow-sm border border-slate-200/80 dark:border-slate-700 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs">
                      <i className={`fa-solid ${cfg.icon}`}></i>
                      <span className="truncate">{cfg.title}</span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 uppercase tracking-wider font-extrabold">
                        {cfg.slideNum}
                      </span>
                      {isStaged ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Staged to upload" />
                      ) : hasPreview ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Active" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Variation Image Uploader & Preview Box */}
            {(() => {
              const activeCfg = VARIATION_CONFIG[activeImageTab];
              const activePreview = previews[activeImageTab];
              const activeStaged = stagedFiles[activeImageTab];
              const currentUrl =
                activeImageTab === "plated"
                  ? form.image_url
                  : activeImageTab === "takeaway"
                  ? form.takeaway_image_url
                  : form.delivery_image_url;

              return (
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {activeCfg.badge}
                      </span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/10 text-[#E36727] border border-amber-500/20">
                        {activeCfg.slideNum}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-xs">{activeCfg.desc}</span>
                  </div>

                  {activePreview ? (
                    <div className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex items-center gap-4">
                        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shrink-0 shadow-sm">
                          <img
                            src={activePreview}
                            alt={form.name || activeCfg.title}
                            onError={(e) => {
                              e.currentTarget.src = activeCfg.defaultFallback;
                            }}
                            className="w-full h-full object-cover"
                          />
                          {activeStaged && (
                            <span className="absolute bottom-1 left-1 right-1 bg-amber-500 text-slate-950 font-black text-[9px] uppercase tracking-wider text-center py-0.5 rounded shadow">
                              Staged
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <div>
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                              {activeStaged
                                ? activeStaged.name
                                : currentUrl
                                ? currentUrl.split("/").pop()
                                : "Default Packaging Image"}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {activeStaged
                                ? `${(activeStaged.size / 1024).toFixed(1)} KB (Ready to upload)`
                                : "Active variation image"}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label className="px-3 py-1.5 bg-[#E36727] hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-all inline-flex items-center gap-1.5">
                              <i className="fa-solid fa-cloud-arrow-up text-[11px]"></i>
                              <span>Upload New Photo</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleVariationFileSelect(activeImageTab, e)}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => handleRemoveVariationImage(activeImageTab)}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-300 font-bold text-xs rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer border border-rose-200/60 dark:border-rose-900/40"
                            >
                              <i className="fa-solid fa-rotate-left text-[11px]"></i>
                              <span>{activeImageTab === "plated" ? "Remove" : "Reset Default"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingVar(activeImageTab);
                      }}
                      onDragLeave={() => setIsDraggingVar(null)}
                      onDrop={(e) => handleVariationDrop(activeImageTab, e)}
                      className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-2xl cursor-pointer transition-all ${
                        isDraggingVar === activeImageTab
                          ? "border-[#E36727] bg-amber-500/10 scale-[1.01]"
                          : "border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:border-[#E36727] hover:bg-amber-500/5"
                      }`}
                    >
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-[#E36727] flex items-center justify-center text-xl mb-2.5">
                        <i className={`fa-solid ${activeCfg.icon}`}></i>
                      </div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200 text-center">
                        Click to upload real {activeCfg.title.toLowerCase()}
                      </p>
                      <p className="text-xs text-slate-400 text-center mt-0.5">
                        or drag &amp; drop file here
                      </p>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleVariationFileSelect(activeImageTab, e)}
                      />
                    </label>
                  )}

                  {/* Custom URL Toggle for this variation */}
                  <div className="flex justify-between items-center pt-1 text-[11px]">
                    <span className="text-slate-400 truncate max-w-[200px]">
                      Path: <code className="text-slate-600 dark:text-slate-300 font-mono text-[10px]">{currentUrl || "None"}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setShowUrlInputs((prev) => ({
                          ...prev,
                          [activeImageTab]: !prev[activeImageTab],
                        }))
                      }
                      className="font-semibold text-slate-400 hover:text-[#E36727] transition-colors cursor-pointer shrink-0"
                    >
                      {showUrlInputs[activeImageTab] ? "Hide URL input" : "Or enter custom URL"}
                    </button>
                  </div>

                  {showUrlInputs[activeImageTab] && (
                    <div className="animate-in fade-in duration-200">
                      <input
                        value={currentUrl || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (activeImageTab === "plated") setForm({ ...form, image_url: val });
                          else if (activeImageTab === "takeaway") setForm({ ...form, takeaway_image_url: val });
                          else setForm({ ...form, delivery_image_url: val });

                          if (val) {
                            setPreviews((prev) => ({
                              ...prev,
                              [activeImageTab]: getProductImageUrl(val),
                            }));
                            setStagedFiles((prev) => ({ ...prev, [activeImageTab]: null }));
                          }
                        }}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:border-[#E36727] transition-colors"
                        placeholder="https://... or /productimg/..."
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Mini Slider Preview Strip showing all 3 slides */}
            <div className="p-2.5 rounded-2xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Customer Slider Preview (3 Variations)
                </span>
                <span className="text-[10px] text-slate-400">Click any slide to edit</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["plated", "takeaway", "delivery"] as ImageVariationTab[]).map((tabKey, idx) => {
                  const cfg = VARIATION_CONFIG[tabKey];
                  const isCurrent = activeImageTab === tabKey;
                  const prev = previews[tabKey];

                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setActiveImageTab(tabKey)}
                      className={`relative rounded-xl overflow-hidden border p-1 text-left transition-all cursor-pointer ${
                        isCurrent
                          ? "border-[#E36727] ring-2 ring-[#E36727]/30 bg-white dark:bg-slate-900"
                          : "border-slate-200 dark:border-slate-700 hover:border-slate-400 bg-slate-50 dark:bg-slate-900/50"
                      }`}
                    >
                      <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800">
                        <img
                          src={prev || cfg.defaultFallback}
                          alt={cfg.title}
                          onError={(e) => {
                            e.currentTarget.src = cfg.defaultFallback;
                          }}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 left-1 bg-black/70 backdrop-blur-xs text-white text-[8px] font-black px-1.5 py-0.5 rounded">
                          Slide {idx + 1}
                        </span>
                      </div>
                      <div className="mt-1 px-1">
                        <p className="text-[10px] font-bold text-slate-800 dark:text-slate-200 truncate">
                          {cfg.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {/* Stock Availability Toggle in Modal */}
          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Stock Availability
                </span>
                <span
                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                    form.is_available
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                  }`}
                >
                  {form.is_available ? "In Stock" : "Out of Stock"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {form.is_available
                  ? "This dish portion is active and can be ordered by customers."
                  : "Marked Out of Stock. Customers cannot add this portion to their basket."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, is_available: !prev.is_available }))}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all shadow-xs ${
                form.is_available
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-rose-600 hover:bg-rose-700 text-white"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${form.is_available ? "bg-white" : "bg-white"}`}></span>
              <span>{form.is_available ? "In Stock" : "Out of Stock"}</span>
            </button>
          </div>

          {editing && (
            <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sync_all_portions}
                  onChange={(e) => setForm({ ...form, sync_all_portions: e.target.checked })}
                  className="mt-0.5 rounded text-[#E36727] focus:ring-[#E36727] w-4 h-4 cursor-pointer"
                />
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-bold">Sync stock status, images &amp; description across all portions of &quot;{form.name || "this item"}&quot;</span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Update all portion sizes of this dish (Regular, Double, Large, Extra Large) with the same availability, photos, and description in the database.
                  </p>
                </div>
              </label>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all disabled:opacity-60 cursor-pointer">
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Product"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ─── Catering Menus / Tiers Tab ─────────────────────────────── */
interface CateringPackageItem {
  id: number;
  name: string;
  badge: string;
  description: string;
  price_per_pax: number;
  min_pax: number;
  inclusions_text: string;
  dessert_text?: string;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
}

interface CateringCategoryItem {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  subtitle?: string;
  description?: string;
  min_price_per_pax?: number;
  min_pax?: number;
  is_active: boolean;
  sort_order?: number;
}

const COMMON_CATEGORY_ICONS = [
  { icon: "fa-om", label: "🪷 Bana / Pirith" },
  { icon: "fa-dharmachakra", label: "☸️ Monk Dana" },
  { icon: "fa-users", label: "👥 Guest Dana" },
  { icon: "fa-champagne-glasses", label: "🥂 Wedding" },
  { icon: "fa-ring", label: "💍 Reception" },
  { icon: "fa-building", label: "🏢 Corporate" },
  { icon: "fa-cake-candles", label: "🎂 Birthday / Party" },
  { icon: "fa-utensils", label: "🍽️ Buffet / Dining" },
  { icon: "fa-bowl-rice", label: "🍚 Traditional Rice" },
  { icon: "fa-star", label: "⭐ Special Offer" },
];

function TiersTab() {
  const [packages, setPackages] = useState<CateringPackageItem[]>([]);
  const [categories, setCategories] = useState<CateringCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CateringPackageItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState<number | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Category Management State
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CateringCategoryItem | null>(null);
  const [submittingCategory, setSubmittingCategory] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<number | null>(null);

  const [categoryForm, setCategoryForm] = useState({
    name: "",
    slug: "",
    icon: "fa-champagne-glasses",
    subtitle: "",
    description: "",
    min_pax: "20",
    sort_order: "0",
    is_active: true,
  });

  const [form, setForm] = useState({
    name: "",
    badge: "Bana / Pirith",
    description: "",
    price_per_pax: "",
    min_pax: "20",
    inclusions_text: "",
    dessert_text: "",
    is_featured: false,
    is_active: true,
    sort_order: "0",
  });

  const fetchCategories = useCallback(async () => {
    try {
      const json = await apiGet("/admin/catering/event-types");
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        setCategories(json.data);
        return;
      }
    } catch {
      try {
        const pubRes = await fetch("http://localhost:5050/api/public/catering/event-types");
        if (pubRes.ok) {
          const pubJson = await pubRes.json();
          if (pubJson.success && Array.isArray(pubJson.data) && pubJson.data.length > 0) {
            setCategories(pubJson.data);
            return;
          }
        }
      } catch { }
    }
  }, []);

  const fetchPackages = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiGet("/admin/catering/packages");
      if (json.data && Array.isArray(json.data)) {
        setPackages(json.data);
        return;
      }
    } catch {
      // Fallback to public endpoint if admin token is absent in local preview
      try {
        const pubRes = await fetch("http://localhost:5050/api/public/catering/packages");
        if (pubRes.ok) {
          const pubJson = await pubRes.json();
          if (pubJson.success && Array.isArray(pubJson.data)) {
            setPackages(pubJson.data);
            return;
          }
        }
      } catch { }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPackages();
    fetchCategories();
  }, [fetchPackages, fetchCategories]);

  // Helper to match package with category
  const matchPackageCategory = (p: CateringPackageItem, cat: CateringCategoryItem) => {
    const badge = (p.badge || "").toLowerCase();
    const catSlug = (cat.slug || "").toLowerCase();
    const catName = (cat.name || "").toLowerCase();

    if (catSlug === "bana" || catName.includes("bana")) {
      return badge.includes("bana") || badge.includes("feast");
    }
    if (catSlug === "dana-monk" || catSlug === "dana_monk" || catName.includes("monk")) {
      return badge === "dana - monk" || badge.includes("monk");
    }
    if (catSlug === "dana-guest" || catSlug === "dana_guest" || catName.includes("guest")) {
      return badge === "dana - guest" || badge.includes("guest");
    }
    return badge === catName || badge.includes(catName) || catName.includes(badge);
  };

  const openCreate = () => {
    setEditing(null);
    const defaultBadge = categories.length > 0 ? categories[0].name : "Bana / Pirith";
    setForm({
      name: "",
      badge: defaultBadge,
      description: "",
      price_per_pax: "",
      min_pax: "20",
      inclusions_text: "",
      dessert_text: "",
      is_featured: false,
      is_active: true,
      sort_order: String(packages.length + 1),
    });
    setShowModal(true);
  };

  const openEdit = (p: CateringPackageItem) => {
    setEditing(p);
    setForm({
      name: p.name,
      badge: p.badge || "Bana / Pirith",
      description: p.description || "",
      price_per_pax: String(p.price_per_pax),
      min_pax: String(p.min_pax || 20),
      inclusions_text: p.inclusions_text || "",
      dessert_text: p.dessert_text || "",
      is_featured: Boolean(p.is_featured),
      is_active: p.is_active !== false,
      sort_order: String(p.sort_order || 0),
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        badge: form.badge.trim(),
        description: form.description.trim(),
        price_per_pax: parseFloat(form.price_per_pax),
        min_pax: parseInt(form.min_pax) || 20,
        inclusions_text: form.inclusions_text.trim(),
        dessert_text: form.dessert_text.trim(),
        is_featured: Boolean(form.is_featured),
        is_active: Boolean(form.is_active),
        sort_order: parseInt(form.sort_order) || 0,
      };

      if (editing) {
        await apiPut(`/admin/catering/packages/${editing.id}`, payload);
      } else {
        await apiPost("/admin/catering/packages", payload);
      }
      setShowModal(false);
      fetchPackages();
    } catch (e: any) {
      alert(e.message || "Failed to save catering menu");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (p: CateringPackageItem) => {
    setToggling(p.id);
    try {
      await apiPut(`/admin/catering/packages/${p.id}`, { is_active: !p.is_active });
      fetchPackages();
    } catch (e: any) {
      alert(e.message || "Failed to toggle status");
    } finally {
      setToggling(null);
    }
  };

  const handleDelete = async (p: CateringPackageItem) => {
    if (!confirm(`Are you sure you want to delete "${p.name}"? This action cannot be undone.`)) {
      return;
    }
    try {
      await apiDelete(`/admin/catering/packages/${p.id}`);
      fetchPackages();
    } catch (e: any) {
      alert(e.message || "Failed to delete catering menu");
    }
  };

  // Category Actions
  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: "",
      slug: "",
      icon: "fa-champagne-glasses",
      subtitle: "",
      description: "",
      min_pax: "20",
      sort_order: String(categories.length + 1),
      is_active: true,
    });
    setShowCategoryModal(true);
  };

  const openEditCategory = (cat: CateringCategoryItem) => {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name,
      slug: cat.slug || "",
      icon: cat.icon || "fa-utensils",
      subtitle: cat.subtitle || "",
      description: cat.description || "",
      min_pax: String(cat.min_pax || 20),
      sort_order: String(cat.sort_order || 0),
      is_active: cat.is_active !== false,
    });
    setShowCategoryModal(true);
  };

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      alert("Category name is required");
      return;
    }
    setSubmittingCategory(true);
    try {
      const generatedSlug = (categoryForm.slug || categoryForm.name)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

      const payload = {
        name: categoryForm.name.trim(),
        slug: generatedSlug || `cat-${Date.now()}`,
        icon: categoryForm.icon.trim() || "fa-utensils",
        subtitle: categoryForm.subtitle.trim(),
        description: categoryForm.description.trim(),
        min_pax: parseInt(categoryForm.min_pax) || 20,
        sort_order: parseInt(categoryForm.sort_order) || 0,
        is_active: Boolean(categoryForm.is_active),
      };

      if (editingCategory) {
        await apiPut(`/admin/catering/event-types/${editingCategory.id}`, payload);
      } else {
        await apiPost("/admin/catering/event-types", payload);
      }

      setShowCategoryModal(false);
      await fetchCategories();
      // If adding new, automatically pre-select it in package form if package modal is open
      setForm((prev) => ({ ...prev, badge: payload.name }));
    } catch (e: any) {
      alert(e.message || "Failed to save catering category");
    } finally {
      setSubmittingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: CateringCategoryItem) => {
    const usageCount = packages.filter((p) => matchPackageCategory(p, cat)).length;
    const confirmMsg =
      usageCount > 0
        ? `Warning: Category "${cat.name}" currently has ${usageCount} package(s) associated with it. Are you sure you want to delete this category?`
        : `Are you sure you want to delete category "${cat.name}"?`;

    if (!confirm(confirmMsg)) return;

    setDeletingCategoryId(cat.id);
    try {
      await apiDelete(`/admin/catering/event-types/${cat.id}`);
      await fetchCategories();
      if (selectedFilter === cat.slug || selectedFilter === String(cat.id)) {
        setSelectedFilter("all");
      }
    } catch (e: any) {
      alert(e.message || "Failed to delete category");
    } finally {
      setDeletingCategoryId(null);
    }
  };

  // Build filter pills list combining database categories and any legacy package badges
  const filterTabs = [
    { key: "all", label: "All Menus", count: packages.length, icon: "fa-layer-group" },
    ...categories.map((cat) => ({
      key: cat.slug || String(cat.id),
      label: cat.name,
      count: packages.filter((p) => matchPackageCategory(p, cat)).length,
      icon: cat.icon || "fa-tag",
    })),
  ];

  // Also include any packages with unique badges not yet in category table
  const unmappedBadges = Array.from(new Set(packages.map((p) => p.badge))).filter(
    (b) => b && !categories.some((c) => matchPackageCategory({ badge: b } as any, c))
  );
  unmappedBadges.forEach((badge) => {
    filterTabs.push({
      key: badge,
      label: badge,
      count: packages.filter((p) => p.badge === badge).length,
      icon: "fa-tag",
    });
  });

  const filteredPackages = packages.filter((p) => {
    if (selectedFilter !== "all") {
      const activeCat = categories.find((c) => (c.slug && c.slug === selectedFilter) || String(c.id) === selectedFilter);
      if (activeCat) {
        if (!matchPackageCategory(p, activeCat)) return false;
      } else {
        if (p.badge !== selectedFilter) return false;
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = p.name.toLowerCase().includes(q);
      const matchBadge = (p.badge || "").toLowerCase().includes(q);
      const matchDesc = (p.description || "").toLowerCase().includes(q);
      const matchInclusions = (p.inclusions_text || "").toLowerCase().includes(q);
      const matchDessert = (p.dessert_text || "").toLowerCase().includes(q);
      return matchName || matchBadge || matchDesc || matchInclusions || matchDessert;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#E36727]"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-serif font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Catering Menus & Packages</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#E36727]/15 text-[#E36727]">
              {categories.length} Categories
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {packages.length} active catering packages synced directly from database.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openCreateCategory}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-xs"
            title="Create a new catering package category"
          >
            <i className="fa-solid fa-folder-plus text-[#E36727]"></i>
            <span>Add Category</span>
          </button>

          <button
            onClick={() => setShowCategoryManager(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
            title="Manage all catering categories"
          >
            <i className="fa-solid fa-list-check text-slate-500"></i>
            <span>Manage Categories</span>
          </button>

          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#E36727] hover:bg-amber-600 text-white rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer transform hover:scale-105 active:scale-95"
          >
            <i className="fa-solid fa-plus"></i>
            <span>Add Catering Menu</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        {/* Dynamic Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shrink-0 ${
                selectedFilter === tab.key
                  ? "bg-[#E36727] text-white shadow-xs"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/60 dark:border-slate-700/60"
              }`}
            >
              {tab.icon && (
                <i
                  className={`${
                    tab.icon.startsWith("fa-") ? `fa-solid ${tab.icon}` : ""
                  } text-[10px] ${selectedFilter === tab.key ? "text-white" : "text-[#E36727]"}`}
                ></i>
              )}
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                  selectedFilter === tab.key
                    ? "bg-white/20 text-white"
                    : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[220px]">
          <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search menu or dishes..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#E36727]"
          />
        </div>
      </div>

      {/* Menus Grid */}
      {filteredPackages.length === 0 ? (
        <div className="py-20 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <i className="fa-solid fa-utensils text-4xl text-slate-300 mb-3 block"></i>
          <p className="text-sm font-bold text-slate-600 dark:text-slate-400">No catering menus match your selection.</p>
          <div className="mt-4 flex justify-center gap-3">
            {selectedFilter !== "all" && (
              <button
                onClick={() => setSelectedFilter("all")}
                className="text-xs text-[#E36727] font-bold hover:underline"
              >
                View All Menus
              </button>
            )}
            <button
              onClick={openCreate}
              className="text-xs bg-[#E36727] text-white font-bold px-3 py-1.5 rounded-xl hover:bg-amber-600"
            >
              + Create Menu in this Category
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPackages.map((pkg) => {
            const isBana = pkg.badge.includes("Bana") || pkg.badge.includes("Feast");
            const isMonk = pkg.badge === "Dana - Monk";
            const isGuest = pkg.badge === "Dana - Guest";

            const inclusions = pkg.inclusions_text
              ? pkg.inclusions_text.split(",").map((s) => s.trim()).filter(Boolean)
              : [];

            return (
              <div
                key={pkg.id}
                className={`bg-white dark:bg-slate-900 rounded-3xl border transition-all shadow-sm flex flex-col justify-between overflow-hidden hover:shadow-md ${
                  pkg.is_active === false
                    ? "opacity-60 border-slate-200 dark:border-slate-800"
                    : "border-slate-200 dark:border-slate-800 hover:border-[#E36727]/60"
                }`}
              >
                {/* Header Banner */}
                <div className="p-5 pb-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/30">
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                        isBana
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                          : isMonk
                          ? "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30"
                          : isGuest
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                      }`}
                    >
                      {pkg.badge}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {pkg.is_featured && (
                        <span className="text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 rounded-md border border-amber-500/20">
                          <i className="fa-solid fa-star text-[9px] mr-1"></i>Featured
                        </span>
                      )}

                      <button
                        disabled={toggling === pkg.id}
                        onClick={() => toggleActive(pkg)}
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          pkg.is_active !== false
                            ? "text-emerald-600 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40"
                            : "text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-950/40"
                        }`}
                        title="Click to toggle active status"
                      >
                        {toggling === pkg.id
                          ? "..."
                          : pkg.is_active !== false
                          ? "Active"
                          : "Inactive"}
                      </button>
                    </div>
                  </div>

                  <h3 className="font-serif font-extrabold text-lg text-slate-900 dark:text-white leading-snug">
                    {pkg.name}
                  </h3>

                  <div className="mt-2 flex items-baseline justify-between">
                    <div>
                      <span className="font-serif text-2xl font-extrabold text-[#E36727]">
                        Rs. {Number(pkg.price_per_pax).toLocaleString()}
                      </span>
                      <span className="text-xs text-slate-400 font-bold ml-1">/ plate</span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Min: {pkg.min_pax || 20} Pax
                    </span>
                  </div>
                </div>

                {/* Body Content */}
                <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
                  <div>
                    {pkg.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {pkg.description}
                      </p>
                    )}

                    {/* Inclusions summary */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        <span>Menu Inclusions:</span>
                        <span className="text-[#E36727]">{inclusions.length} items</span>
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto custom-scrollbar">
                        {inclusions.slice(0, 6).map((item, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md truncate max-w-[200px]"
                            title={item}
                          >
                            {item}
                          </span>
                        ))}
                        {inclusions.length > 6 && (
                          <span className="text-[10px] text-slate-400 px-1 py-0.5 font-bold">
                            +{inclusions.length - 6} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dessert summary */}
                    {pkg.dessert_text && (
                      <div className="mt-2.5 pt-2.5 border-t border-dashed border-amber-200/80 dark:border-amber-900/40">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-400 uppercase tracking-wider mb-1.5">
                          <i className="fa-solid fa-ice-cream text-[10px]"></i>
                          <span>Dessert:</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {pkg.dessert_text
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((dItem, dIdx) => (
                              <span
                                key={dIdx}
                                className="text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40 px-2 py-0.5 rounded-md font-medium"
                              >
                                {dItem}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
                    <button
                      onClick={() => openEdit(pkg)}
                      className="flex-1 py-2 text-xs font-bold border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <i className="fa-solid fa-pen-to-square text-amber-500"></i>
                      <span>Edit Menu</span>
                    </button>

                    <button
                      onClick={() => handleDelete(pkg)}
                      className="px-3 py-2 text-xs font-bold border border-red-200 dark:border-red-900/50 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 transition-colors cursor-pointer flex items-center justify-center"
                      title="Delete menu"
                    >
                      <i className="fa-solid fa-trash-can"></i>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit / Add Menu Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? `Edit Menu: ${editing.name}` : "Add Catering Menu"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Menu Name <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="e.g. Bana / Pirith Dinner - Menu 01"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  Category / Badge <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={openCreateCategory}
                  className="text-xs font-bold text-[#E36727] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <i className="fa-solid fa-plus text-[10px]"></i> New Category
                </button>
              </div>
              <select
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors cursor-pointer"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} {c.subtitle ? `— ${c.subtitle}` : ""}
                  </option>
                ))}
                {/* Include other custom badges from existing packages if not in categories list */}
                {Array.from(new Set(packages.map((p) => p.badge)))
                  .filter((b) => b && !categories.some((c) => c.name.toLowerCase() === b.toLowerCase()))
                  .map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Price Per Pax (Rs.) <span className="text-red-500">*</span>
              </label>
              <input
                required
                type="number"
                min="0"
                step="1"
                value={form.price_per_pax}
                onChange={(e) => setForm({ ...form, price_per_pax: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="1000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Minimum Pax
              </label>
              <input
                required
                type="number"
                min="1"
                value={form.min_pax}
                onChange={(e) => setForm({ ...form, min_pax: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="20"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Sort Order
              </label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="1"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="Short overview of this catering menu"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Menu Courses & Inclusions (Comma-separated)
            </label>
            <textarea
              rows={3}
              value={form.inclusions_text}
              onChange={(e) => setForm({ ...form, inclusions_text: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="Keeri Samba Steam Rice, Red Rice, Thalapath Fish Ambulthiyal, Dhal Curry, ..."
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Enter each dish separated by a comma. These will display as individual items in the customer menu.
            </span>
          </div>

          <div>
            <label className="block text-sm font-bold text-amber-700 dark:text-amber-400 mb-1.5 flex items-center gap-1.5">
              <i className="fa-solid fa-ice-cream text-xs"></i>
              Dessert (Comma-separated)
            </label>
            <input
              value={form.dessert_text}
              onChange={(e) => setForm({ ...form, dessert_text: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/20 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="Watalappam, Fresh Fruits Salad, Ice Cream, ..."
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Enter desserts separated by a comma. These will display under the dedicated &quot;Dessert&quot; section in both the customer menu and admin portal.
            </span>
          </div>

          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                className="w-4 h-4 rounded text-[#E36727] focus:ring-[#E36727] cursor-pointer"
              />
              <span>Featured Package</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="w-4 h-4 rounded text-[#E36727] focus:ring-[#E36727] cursor-pointer"
              />
              <span>Active & Bookable</span>
            </label>
          </div>

          <div className="flex gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all disabled:opacity-60 cursor-pointer shadow-md"
            >
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Catering Menu"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Category Modal */}
      <Modal
        isOpen={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        title={editingCategory ? `Edit Category: ${editingCategory.name}` : "Add Catering Category"}
      >
        <form onSubmit={handleCategorySubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Category Name <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={categoryForm.name}
              onChange={(e) => {
                const name = e.target.value;
                setCategoryForm((prev) => ({
                  ...prev,
                  name,
                  slug: editingCategory
                    ? prev.slug
                    : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
                }));
              }}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="e.g. Wedding Receptions, Corporate Buffets, Birthday Parties"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Category Slug / Identifier
              </label>
              <input
                value={categoryForm.slug}
                onChange={(e) => setCategoryForm({ ...categoryForm, slug: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="e.g. wedding-receptions"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Used internally for URLs and filters</span>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Icon (FontAwesome / Emoji)
              </label>
              <div className="flex gap-2">
                <input
                  value={categoryForm.icon}
                  onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors font-mono"
                  placeholder="fa-champagne-glasses"
                />
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-sm text-[#E36727] shrink-0">
                  {categoryForm.icon.startsWith("fa-") ? (
                    <i className={`fa-solid ${categoryForm.icon}`}></i>
                  ) : (
                    <span>{categoryForm.icon || "🍽️"}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Icon Selector Pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">
              Quick Icon Suggestions:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_CATEGORY_ICONS.map((item) => (
                <button
                  key={item.icon}
                  type="button"
                  onClick={() => setCategoryForm({ ...categoryForm, icon: item.icon })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                    categoryForm.icon === item.icon
                      ? "bg-[#E36727] text-white border-[#E36727]"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#E36727]"
                  }`}
                >
                  <i className={`fa-solid ${item.icon} text-[10px]`}></i>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Subtitle / Badge Label
            </label>
            <input
              value={categoryForm.subtitle}
              onChange={(e) => setCategoryForm({ ...categoryForm, subtitle: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="e.g. Luxury Banqueting & Wedding Receptions"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows={2}
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
              placeholder="Short overview describing menus in this category"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Default Minimum Pax
              </label>
              <input
                type="number"
                min="1"
                value={categoryForm.min_pax}
                onChange={(e) => setCategoryForm({ ...categoryForm, min_pax: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="20"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Sort Order
              </label>
              <input
                type="number"
                value={categoryForm.sort_order}
                onChange={(e) => setCategoryForm({ ...categoryForm, sort_order: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors"
                placeholder="1"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={categoryForm.is_active}
                onChange={(e) => setCategoryForm({ ...categoryForm, is_active: e.target.checked })}
                className="w-4 h-4 rounded text-[#E36727] focus:ring-[#E36727] cursor-pointer"
              />
              <span>Active Category (Visible to Customers)</span>
            </label>
          </div>

          <div className="flex gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowCategoryModal(false)}
              className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingCategory}
              className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all disabled:opacity-60 cursor-pointer shadow-md"
            >
              {submittingCategory ? "Saving..." : editingCategory ? "Update Category" : "Create Category"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Category Manager Modal */}
      <Modal
        isOpen={showCategoryManager}
        onClose={() => setShowCategoryManager(false)}
        title="Manage Catering Categories"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Total {categories.length} categories defined in system.
            </span>
            <button
              onClick={() => {
                setShowCategoryManager(false);
                openCreateCategory();
              }}
              className="px-3 py-1.5 bg-[#E36727] hover:bg-amber-600 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <i className="fa-solid fa-plus text-[10px]"></i> Add New Category
            </button>
          </div>

          {categories.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">
              No categories configured yet. Click above to add your first catering category.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {categories.map((cat) => {
                const count = packages.filter((p) => matchPackageCategory(p, cat)).length;
                return (
                  <div
                    key={cat.id}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3 hover:border-amber-400 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-[#E36727] border border-amber-500/20 flex items-center justify-center text-sm shrink-0">
                        {cat.icon && cat.icon.startsWith("fa-") ? (
                          <i className={`fa-solid ${cat.icon}`}></i>
                        ) : (
                          <span>{cat.icon || "🍽️"}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {cat.name}
                          </h4>
                          {cat.is_active === false && (
                            <span className="text-[9px] bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400 px-1.5 py-0.2 rounded font-bold">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-2 mt-0.5">
                          <span>{cat.subtitle || `Slug: ${cat.slug}`}</span>
                          <span>•</span>
                          <span className="text-[#E36727] font-semibold">{count} package{count === 1 ? "" : "s"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setShowCategoryManager(false);
                          openEditCategory(cat);
                        }}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-[#E36727] text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                        title="Edit category"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>

                      <button
                        disabled={deletingCategoryId === cat.id}
                        onClick={() => handleDeleteCategory(cat)}
                        className="px-2.5 py-1.5 bg-red-50 dark:bg-red-950/30 text-red-600 hover:bg-red-100 text-xs font-bold rounded-lg border border-red-200 dark:border-red-900/40 cursor-pointer transition-colors"
                        title="Delete category"
                      >
                        {deletingCategoryId === cat.id ? "..." : <i className="fa-solid fa-trash-can"></i>}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              onClick={() => setShowCategoryManager(false)}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}


/* ─── Addons Tab (Additional Charge Items & Free Services) ─────────── */
interface PolicyItem {
  id: string;
  title: string;
  icon: string;
  description: string;
}

interface ServiceTermsData {
  section_title: string;
  policies: PolicyItem[];
}

function AddonsTab() {
  const [addons, setAddons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", price_per_pax: "", icon: "" });

  // Free Services / Terms & Policies State
  const [serviceTerms, setServiceTerms] = useState<ServiceTermsData>({
    section_title: "Important Service Terms & Logistics Policies",
    policies: [
      {
        id: "equipment-staff",
        title: "Equipment & Staff",
        icon: "fa-utensils",
        description: "Service includes Plateware, Glassware, Cutlery, Trays, Serviettes, Water Dispensers, and Hand Washing Sinks. Experienced serving staff supervised directly by our floor managers.",
      },
      {
        id: "large-event-amenities",
        title: "Large Event Amenities",
        icon: "fa-tent",
        description: "Hut / Canopy, Tables, and Plastic Chairs will be provided Free of Charge for above 150 Guests. Lighting & Transport charges will be added additionally based on distance.",
      },
    ],
  });
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PolicyItem | null>(null);
  const [policyForm, setPolicyForm] = useState({ title: "", icon: "fa-utensils", description: "" });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [titleModalOpen, setTitleModalOpen] = useState(false);
  const [titleForm, setTitleForm] = useState("");

  const fetchAddons = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiGet("/admin/catering/addons");
      setAddons(json.data || []);
    } catch { } finally { setLoading(false); }
  }, []);

  const fetchServiceTerms = useCallback(async () => {
    try {
      const json = await apiGet("/admin/settings/key/catering_service_terms");
      if (json.success && json.data?.setting_value) {
        const parsed = typeof json.data.setting_value === "string"
          ? JSON.parse(json.data.setting_value)
          : json.data.setting_value;
        if (parsed && Array.isArray(parsed.policies)) {
          setServiceTerms(parsed);
        }
      }
    } catch { }
  }, []);

  useEffect(() => {
    fetchAddons();
    fetchServiceTerms();
  }, [fetchAddons, fetchServiceTerms]);

  const openEdit = (a: any) => {
    setEditing(a);
    setForm({ name: a.name, description: a.description || "", price_per_pax: a.price_per_pax, icon: a.icon || "" });
    setShowModal(true);
  };

  const handleDeleteAddon = async (id: number, name: string) => {
    if (!confirm(`Are you sure you want to remove "${name}" from Additional Charge Items?`)) return;
    try {
      await apiDelete(`/admin/catering/addons/${id}`);
      fetchAddons();
    } catch (e: any) {
      alert(e.message || "Failed to remove item.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = { ...form, price_per_pax: parseFloat(form.price_per_pax) };
      if (editing) await apiPut(`/admin/catering/addons/${editing.id}`, payload);
      else await apiPost("/admin/catering/addons", payload);
      setShowModal(false);
      fetchAddons();
    } catch (e: any) { alert(e.message); } finally { setSubmitting(false); }
  };

  // ─── Free Services & Policies Handlers ───
  const saveServiceTermsToBackend = async (newTerms: ServiceTermsData) => {
    setSavingPolicy(true);
    try {
      await apiPut("/admin/settings/key/catering_service_terms", {
        setting_value: JSON.stringify(newTerms),
        description: "Complimentary service terms and logistics policies for catering",
      });
      setServiceTerms(newTerms);
    } catch (e: any) {
      alert(e.message || "Failed to save terms.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const openAddPolicy = () => {
    setEditingPolicy(null);
    setPolicyForm({ title: "", icon: "fa-utensils", description: "" });
    setPolicyModalOpen(true);
  };

  const openEditPolicy = (p: PolicyItem) => {
    setEditingPolicy(p);
    setPolicyForm({ title: p.title, icon: p.icon || "fa-circle-check", description: p.description });
    setPolicyModalOpen(true);
  };

  const handlePolicySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let updatedPolicies: PolicyItem[];
    if (editingPolicy) {
      updatedPolicies = serviceTerms.policies.map((p) =>
        p.id === editingPolicy.id ? { ...p, ...policyForm } : p
      );
    } else {
      const newPolicy: PolicyItem = {
        id: "policy-" + Date.now(),
        title: policyForm.title,
        icon: policyForm.icon || "fa-circle-check",
        description: policyForm.description,
      };
      updatedPolicies = [...serviceTerms.policies, newPolicy];
    }

    const updatedTerms = { ...serviceTerms, policies: updatedPolicies };
    await saveServiceTermsToBackend(updatedTerms);
    setPolicyModalOpen(false);
  };

  const handleDeletePolicy = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to remove the policy card "${title}"?`)) return;
    const updatedPolicies = serviceTerms.policies.filter((p) => p.id !== id);
    const updatedTerms = { ...serviceTerms, policies: updatedPolicies };
    await saveServiceTermsToBackend(updatedTerms);
  };

  const openEditTitle = () => {
    setTitleForm(serviceTerms.section_title);
    setTitleModalOpen(true);
  };

  const handleTitleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedTerms = { ...serviceTerms, section_title: titleForm.trim() || "Important Service Terms & Logistics Policies" };
    await saveServiceTermsToBackend(updatedTerms);
    setTitleModalOpen(false);
  };

  if (loading) return <div className="flex justify-center py-24"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#E36727]"></div></div>;

  return (
    <div className="space-y-8">
      {/* ─── Part 1: Additional Charge Items ─── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-serif font-bold text-slate-900 dark:text-white">
              Additional Charge Plate Items
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extra paper plate wraps, fruits, and sweets billed additionally to clients.
            </p>
          </div>
          <button onClick={() => { setEditing(null); setForm({ name: "", description: "", price_per_pax: "", icon: "" }); setShowModal(true); }} className="flex items-center gap-2 px-4 py-2.5 bg-[#E36727] hover:bg-amber-600 text-white rounded-xl font-bold text-sm transition-all shadow-md cursor-pointer transform hover:scale-105 active:scale-95">
            <i className="fa-solid fa-plus"></i> Add Item
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {addons.length === 0 ? (
              <div className="py-16 text-center">
                <i className="fa-solid fa-plate-wheat text-4xl text-slate-300 mb-3 block"></i>
                <p className="text-slate-500 text-xs">No additional charge items found.</p>
              </div>
            ) : addons.map((addon) => (
              <div key={addon.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 py-3.5 sm:py-4 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#E36727]/10 text-[#E36727] flex items-center justify-center flex-shrink-0 mt-0.5">
                    <i className={`fa-solid ${addon.icon || "fa-plate-wheat"} text-sm sm:text-base`}></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">{addon.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{addon.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/60">
                  <p className="font-extrabold text-[#E36727] text-xs sm:text-sm whitespace-nowrap">+Rs. {Number(addon.price_per_pax).toLocaleString()}/pax</p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(addon)} className="text-xs font-bold text-slate-400 hover:text-[#E36727] transition-colors cursor-pointer p-1.5 sm:p-2 rounded-lg hover:bg-amber-500/10" title="Edit Item">
                      <i className="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onClick={() => handleDeleteAddon(addon.id, addon.name)} className="text-xs font-bold text-slate-400 hover:text-red-500 transition-colors cursor-pointer p-1.5 sm:p-2 rounded-lg hover:bg-red-500/10" title="Remove Item">
                      <i className="fa-solid fa-trash-can"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Part 2: Free Services / Important Service Terms & Logistics Policies ─── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <h2 className="text-lg font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{serviceTerms.section_title}</span>
                <button
                  type="button"
                  onClick={openEditTitle}
                  className="text-xs text-slate-400 hover:text-[#E36727] p-1 cursor-pointer"
                  title="Edit Section Title"
                >
                  <i className="fa-solid fa-pencil"></i>
                </button>
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage complimentary terms, equipment, staff, and free event amenity policies shown on the public catering page.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddPolicy}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-slate-800 hover:bg-[#E36727] dark:hover:bg-[#E36727] text-white rounded-xl font-bold text-sm transition-all shadow-md cursor-pointer shrink-0"
          >
            <i className="fa-solid fa-plus"></i> Add Free Service Policy
          </button>
        </div>

        {/* Policy Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {serviceTerms.policies.length === 0 ? (
            <div className="col-span-full py-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
              No service terms configured. Click &ldquo;Add Free Service Policy&rdquo; to add one.
            </div>
          ) : (
            serviceTerms.policies.map((policy) => (
              <div
                key={policy.id}
                className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-3 shadow-xs hover:border-[#E36727]/60 transition-all flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-[#E36727]/10 text-[#E36727] flex items-center justify-center text-sm shrink-0">
                        <i className={`fa-solid ${policy.icon || "fa-circle-check"}`}></i>
                      </span>
                      <span>{policy.title}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditPolicy(policy)}
                        className="text-xs text-slate-400 hover:text-[#E36727] p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        title="Edit Policy"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePolicy(policy.id, policy.title)}
                        className="text-xs text-slate-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-500/10 cursor-pointer transition-colors"
                        title="Remove Policy"
                      >
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line pt-1">
                    {policy.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                    <i className="fa-solid fa-circle-check text-[10px]"></i> Active on Public Page
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">Icon: {policy.icon}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ─── Modal 1: Add / Edit Additional Charge Item ─── */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? "Edit Item" : "Add Additional Item"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Item Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="e.g. Dish Of Fruits (Large Paper Plate with Wrapping)" />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Description</label>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="Brief description" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Price per Pax / Plate (Rs.)</label>
              <input required type="number" min="0" value={form.price_per_pax} onChange={(e) => setForm({ ...form, price_per_pax: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="0.00" />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Icon (FontAwesome)</label>
              <input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="fa-apple-whole" />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl disabled:opacity-60 cursor-pointer">
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Item"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Modal 2: Add / Edit Policy Card ─── */}
      <Modal isOpen={policyModalOpen} onClose={() => setPolicyModalOpen(false)} title={editingPolicy ? "Edit Free Service / Policy" : "Add Free Service / Policy"}>
        <form onSubmit={handlePolicySubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Policy / Service Title</label>
            <input required value={policyForm.title} onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="e.g. Equipment & Staff" />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Icon (FontAwesome)</label>
            <div className="flex gap-2">
              <input value={policyForm.icon} onChange={(e) => setPolicyForm({ ...policyForm, icon: e.target.value })} className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="e.g. fa-utensils, fa-tent, fa-gift" />
              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#E36727] flex items-center justify-center text-lg">
                <i className={`fa-solid ${policyForm.icon || "fa-circle-check"}`}></i>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {["fa-utensils", "fa-tent", "fa-gift", "fa-truck", "fa-users", "fa-chair", "fa-plate-wheat"].map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setPolicyForm({ ...policyForm, icon: ic })}
                  className={`px-2 py-1 rounded-lg text-xs border cursor-pointer ${policyForm.icon === ic ? "border-[#E36727] bg-[#E36727]/10 text-[#E36727]" : "border-slate-200 dark:border-slate-700 text-slate-500"}`}
                >
                  <i className={`fa-solid ${ic} mr-1`}></i> {ic.replace("fa-", "")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Policy Description / Service Terms</label>
            <textarea required rows={4} value={policyForm.description} onChange={(e) => setPolicyForm({ ...policyForm, description: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="Detail the complimentary amenities, staffing, and logistics conditions..." />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setPolicyModalOpen(false)} className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingPolicy} className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl disabled:opacity-60 cursor-pointer">
              {savingPolicy ? "Saving..." : editingPolicy ? "Save Changes" : "Add Policy"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Modal 3: Edit Section Title ─── */}
      <Modal isOpen={titleModalOpen} onClose={() => setTitleModalOpen(false)} title="Edit Section Title">
        <form onSubmit={handleTitleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">Section Title</label>
            <input required value={titleForm} onChange={(e) => setTitleForm(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#E36727] transition-colors" placeholder="e.g. Important Service Terms & Logistics Policies" />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setTitleModalOpen(false)} className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingPolicy} className="flex-1 py-3 bg-[#E36727] hover:bg-amber-600 text-white font-extrabold rounded-xl disabled:opacity-60 cursor-pointer">
              {savingPolicy ? "Saving..." : "Save Title"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
