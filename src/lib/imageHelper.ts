/**
 * Helper to resolve product image URLs.
 * Works seamlessly with both absolute URLs (e.g. Unsplash / CDN)
 * and relative local backend paths (e.g. /productimg/rice/chicken-fried-rice.jpeg).
 */
export function getProductImageUrl(url?: string | null): string {
  if (!url || typeof url !== "string" || url.trim() === "") {
    return "http://localhost:5050/productimg/default-food.svg";
  }

  const trimmed = url.trim();

  // Already a full external or backend URL
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:")) {
    return trimmed;
  }

  // Relative backend path (e.g. /productimg/... or /uploads/...)
  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5050";
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${backendBase}${normalizedPath}`;
}

