"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";

declare global {
  interface Window {
    L: any;
    google: any;
    gm_authFailure?: () => void;
    __googleMapsLoadingPromise?: Promise<void>;
    __googleMapsAuthFailed?: boolean;
  }
}

export interface MapPinPickerProps {
  onLocationSelect: (
    address: string,
    lat: number,
    lng: number,
    mapsUrl: string,
    isEligible: boolean,
    distanceKm: number,
    transportLevel?: string,
    deliveryFee?: number
  ) => void;
  zoneName?: string;
  initialLat?: number;
  initialLng?: number;
}

// Catering Hub GPS Coordinates (Handapangoda Hub)
export const CATERING_HUB: [number, number] = [6.815643465662816, 80.14443856545373];
export const MAX_DELIVERY_RADIUS_KM = 6.0;

// Approximate centers for known delivery hubs & zones around Handapangoda (calibrated within express radius)
export const ZONE_CENTERS: Record<string, [number, number]> = {
  Handapangoda: [6.815643465662816, 80.14443856545373],
  Bope: [6.814179358881084, 80.13509274114442],
  Padukka: [6.834027145738915, 80.13582657751813],
  Paddukka: [6.834027145738915, 80.13582657751813],
  Horana: [6.796881616699938, 80.06707385348877],
  Meepe: [6.83148798888172, 80.08123275003227],
  Ingiriya: [6.769652974592565, 80.1020108022683],
  Labugama: [6.809435721737264, 80.19036709810605],
  Waga: [6.84175974972187, 80.14585323415648],
};

export function findZoneCoordinates(name?: string | null): [number, number] | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  for (const [key, coords] of Object.entries(ZONE_CENTERS)) {
    const k = key.toLowerCase();
    if (n.includes(k) || k.includes(n)) {
      return coords;
    }
  }
  const normalized = n.replace(/dd/g, "d");
  for (const [key, coords] of Object.entries(ZONE_CENTERS)) {
    const k = key.toLowerCase().replace(/dd/g, "d");
    if (normalized.includes(k) || k.includes(normalized)) {
      return coords;
    }
  }
  return null;
}

export interface TransportLevelInfo {
  level: number;
  label: string;
  fee: number;
  minKm: number;
  maxKm: number;
}

/**
 * 9 Transport costing levels matching client reference image
 * Calculated according to actual real road distance
 */
export const TRANSPORT_LEVELS: TransportLevelInfo[] = [
  { level: 1, minKm: 0, maxKm: 1.0, fee: 150.0, label: "Transport level 1 (0.5km - 1km)" },
  { level: 2, minKm: 1.0, maxKm: 2.0, fee: 200.0, label: "Transport level 2 (1km - 2km)" },
  { level: 3, minKm: 2.0, maxKm: 3.0, fee: 250.0, label: "Transport level 3 (2km - 3km)" },
  { level: 4, minKm: 3.0, maxKm: 4.0, fee: 300.0, label: "Transport level 4 (3km - 4km)" },
  { level: 5, minKm: 4.0, maxKm: 5.0, fee: 400.0, label: "Transport level 5 (4km - 5km)" },
  { level: 6, minKm: 5.0, maxKm: 6.0, fee: 500.0, label: "Transport level 6 (5km - 6km)" },
  { level: 7, minKm: 6.0, maxKm: 7.0, fee: 600.0, label: "Transport level 7 (6km - 7km)" },
  { level: 8, minKm: 7.0, maxKm: 9.0, fee: 800.0, label: "Transport level 8 (7km - 9km)" },
  { level: 9, minKm: 9.0, maxKm: 999.0, fee: 1100.0, label: "Transport level 9 (more than 9km)" },
];

export function getTransportLevel(roadDistanceKm: number, straightDistanceKm?: number | null): {
  isEligible: boolean;
  level: number | null;
  label: string;
  fee: number;
} {
  const roadDist = Number(roadDistanceKm);
  const straightDist = straightDistanceKm !== undefined && straightDistanceKm !== null ? Number(straightDistanceKm) : null;

  // Strict 6km radius boundary check
  if (straightDist !== null && straightDist > MAX_DELIVERY_RADIUS_KM) {
    return {
      isEligible: false,
      level: null,
      label: "Out of 6km radius (Delivery unavailable)",
      fee: 0,
    };
  }

  if (isNaN(roadDist)) {
    return {
      isEligible: false,
      level: null,
      label: "Invalid distance",
      fee: 0,
    };
  }

  const matched = TRANSPORT_LEVELS.find((t) => roadDist <= t.maxKm);
  if (matched) {
    return {
      isEligible: true,
      level: matched.level,
      label: matched.label,
      fee: matched.fee,
    };
  }

  const lastLevel = TRANSPORT_LEVELS[TRANSPORT_LEVELS.length - 1];
  return {
    isEligible: true,
    level: lastLevel.level,
    label: lastLevel.label,
    fee: lastLevel.fee,
  };
}

/**
 * Great-circle distance using Haversine formula
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2 = CATERING_HUB[0],
  lon2 = CATERING_HUB[1]
): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
    Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Calculates driving road distance using Google Distance Matrix API if available,
 * with OSRM driving router and Haversine fallback
 */
export async function calculateRoadDistanceKm(
  lat: number,
  lng: number,
  hubLat = CATERING_HUB[0],
  hubLng = CATERING_HUB[1]
): Promise<number> {
  // 1. Google Maps DistanceMatrixService / DirectionsService if Google Maps is loaded in browser
  if (typeof window !== "undefined" && !window.__googleMapsAuthFailed && window.google?.maps) {
    if (window.google.maps.DistanceMatrixService) {
      try {
        const service = new window.google.maps.DistanceMatrixService();
        const res = await new Promise<any>((resolve) => {
          service.getDistanceMatrix(
            {
              origins: [{ lat: hubLat, lng: hubLng }],
              destinations: [{ lat, lng }],
              travelMode: window.google.maps.TravelMode.DRIVING,
              unitSystem: window.google.maps.UnitSystem.METRIC,
            },
            (response: any, status: string) => {
              if (status === "OK") resolve(response);
              else resolve(null);
            }
          );
        });
        if (res?.rows?.[0]?.elements?.[0]?.status === "OK") {
          const meters = res.rows[0].elements[0].distance.value;
          return Math.round((meters / 1000) * 100) / 100;
        }
      } catch (err) {
        console.warn("Google Distance Matrix error, trying DirectionsService:", err);
      }
    }

    if (window.google.maps.DirectionsService) {
      try {
        const dirService = new window.google.maps.DirectionsService();
        const dirRes = await new Promise<any>((resolve) => {
          dirService.route(
            {
              origin: { lat: hubLat, lng: hubLng },
              destination: { lat, lng },
              travelMode: window.google.maps.TravelMode.DRIVING,
            },
            (result: any, status: string) => {
              if (status === "OK") resolve(result);
              else resolve(null);
            }
          );
        });
        const legMeters = dirRes?.routes?.[0]?.legs?.[0]?.distance?.value;
        if (typeof legMeters === "number") {
          return Math.round((legMeters / 1000) * 100) / 100;
        }
      } catch (err) {
        console.warn("Google Directions error, falling back to OSRM:", err);
      }
    }
  }

  // 2. Project OSRM driving router
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${hubLng},${hubLat};${lng},${lat}?overview=false`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      if (data.code === "Ok" && data.routes && data.routes[0]) {
        return Math.round((data.routes[0].distance / 1000) * 100) / 100;
      }
    }
  } catch (err) {
    console.warn("OSRM road calculation fallback:", err);
  }

  // 3. Fallback: Haversine with a 1.25 road factor
  const straightLine = calculateDistanceKm(lat, lng, hubLat, hubLng);
  return Math.round(straightLine * 1.25 * 100) / 100;
}

const createPinHtml = (outOfRadius: boolean) => {
  if (outOfRadius) {
    return `
      <div style="position: relative; width: 40px; height: 50px; transform: translate(-50%, -100%); cursor: grab;">
        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%); border-radius: 50% 50% 50% 0; transform: rotate(-45deg); border: 3px solid #ffffff; box-shadow: 0 6px 16px rgba(239, 68, 68, 0.65); display: flex; align-items: center; justify-content: center;">
          <span style="transform: rotate(45deg); color: #ffffff; font-size: 16px; font-weight: 800;">⚠️</span>
        </div>
        <div style="width: 14px; height: 5px; background: rgba(0,0,0,0.4); border-radius: 50%; margin: -2px auto 0; filter: blur(1.5px);"></div>
      </div>
    `;
  }
  return `
    <div style="position: relative; width: 40px; height: 50px; transform: translate(-50%, -100%); cursor: grab;">
      <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #E36727 0%, #b84a12 100%); border-radius: 50% 50% 50% 0; transform: rotate(-45deg); border: 3px solid #ffffff; box-shadow: 0 6px 14px rgba(227, 103, 39, 0.55); display: flex; align-items: center; justify-content: center;">
        <span style="transform: rotate(45deg); color: #ffffff; font-size: 16px; font-weight: 800;">📍</span>
      </div>
      <div style="width: 14px; height: 5px; background: rgba(0,0,0,0.35); border-radius: 50%; margin: -2px auto 0; filter: blur(1.5px);"></div>
    </div>
  `;
};

// Helper: Dynamically load Google Maps script
function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.maps) return Promise.resolve();

  if (window.__googleMapsLoadingPromise) {
    return window.__googleMapsLoadingPromise;
  }

  window.__googleMapsLoadingPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById("google-maps-script");
    if (existing) {
      const interval = setInterval(() => {
        if (window.google?.maps) {
          clearInterval(interval);
          resolve();
        }
      }, 100);
      return;
    }

    const script = document.createElement("script");
    script.id = "google-maps-script";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = (e) => reject(e);
    document.head.appendChild(script);
  });

  return window.__googleMapsLoadingPromise;
}

export default function MapPinPicker({
  onLocationSelect,
  zoneName = "Handapangoda",
  initialLat,
  initialLng,
}: MapPinPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const autocompleteInputRef = useRef<HTMLInputElement | null>(null);

  const googleMapRef = useRef<any>(null);
  const googleMarkerRef = useRef<any>(null);
  const leafletMapRef = useRef<any>(null);
  const leafletMarkerRef = useRef<any>(null);

  const [activeEngine, setActiveEngine] = useState<"google" | "leaflet">("leaflet");
  const [loadingMap, setLoadingMap] = useState(true);
  const [geocoding, setGeocoding] = useState(false);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(() => {
    if (initialLat && initialLng) return { lat: initialLat, lng: initialLng };
    const matchedCoords = findZoneCoordinates(zoneName);
    const center = matchedCoords || CATERING_HUB;
    return { lat: center[0], lng: center[1] };
  });

  const [distanceFromHub, setDistanceFromHub] = useState<number>(() =>
    calculateDistanceKm(coords.lat, coords.lng)
  );
  const [currentTransport, setCurrentTransport] = useState<{
    isEligible: boolean;
    level: number | null;
    label: string;
    fee: number;
  } | null>(() => getTransportLevel(calculateDistanceKm(coords.lat, coords.lng) * 1.25, calculateDistanceKm(coords.lat, coords.lng)));
  const [isOutOfRadius, setIsOutOfRadius] = useState<boolean>(() =>
    calculateDistanceKm(coords.lat, coords.lng) > MAX_DELIVERY_RADIUS_KM
  );

  const [resolvedAddress, setResolvedAddress] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Update marker visuals on both engines
  const updateMarkerVisual = useCallback((outOfRadius: boolean, dist: number, tierLabel?: string) => {
    // 1. Google Maps marker icon update
    if (googleMarkerRef.current && window.google?.maps) {
      googleMarkerRef.current.setIcon({
        url: outOfRadius
          ? "https://maps.google.com/mapfiles/ms/icons/red-dot.png"
          : "https://maps.google.com/mapfiles/ms/icons/green-dot.png",
      });
      googleMarkerRef.current.setTitle(
        outOfRadius
          ? `⚠️ Out of 6km radius (${dist.toFixed(2)} km) - Delivery Unavailable`
          : `📍 Pinned Doorstep (${dist.toFixed(2)} km road dist • ${tierLabel || "Delivery Available"})`
      );
    }

    // 2. Leaflet marker icon update
    if (leafletMarkerRef.current && window.L) {
      const customPinIcon = window.L.divIcon({
        className: "leaflet-custom-marker",
        html: createPinHtml(outOfRadius),
        iconSize: [40, 50],
        iconAnchor: [20, 50],
      });
      leafletMarkerRef.current.setIcon(customPinIcon);
      leafletMarkerRef.current.setTooltipContent(
        outOfRadius
          ? `⚠️ Out of 6km Road Radius (${dist.toFixed(2)} km) - Delivery Unavailable`
          : `📍 Pinned Doorstep (${dist.toFixed(2)} km road dist • ${tierLabel || "Delivery Available"})`
      );
    }
  }, []);

  // Reverse geocode & evaluate road radius
  const handleLocationUpdate = useCallback(
    async (lat: number, lng: number) => {
      setGeocoding(true);
      try {
        const straightDist = calculateDistanceKm(lat, lng);
        const outOfRadius = straightDist > MAX_DELIVERY_RADIUS_KM;
        const isEligible = !outOfRadius;

        let roadDist = straightDist;
        let transport = getTransportLevel(roadDist, straightDist);

        if (!outOfRadius) {
          roadDist = await calculateRoadDistanceKm(lat, lng);
          transport = getTransportLevel(roadDist, straightDist);
        }

        setDistanceFromHub(roadDist);
        setIsOutOfRadius(outOfRadius);
        setCurrentTransport(transport);
        updateMarkerVisual(outOfRadius, roadDist, transport.label);

        let finalFormatted = "";

        // 1. If Google Maps Geocoder is available
        if (window.google?.maps?.Geocoder) {
          try {
            const geocoder = new window.google.maps.Geocoder();
            const gRes = await new Promise<string | null>((resolve) => {
              geocoder.geocode({ location: { lat, lng } }, (results: any, status: string) => {
                if (status === "OK" && results && results[0]) {
                  resolve(results[0].formatted_address);
                } else {
                  resolve(null);
                }
              });
            });
            if (gRes) finalFormatted = gRes;
          } catch { }
        }

        // 2. Fallback to OpenStreetMap Nominatim
        if (!finalFormatted) {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
              { headers: { "User-Agent": "AhasGawwaCateringDelivery/1.0" } }
            );
            const json = await res.json();
            const displayName = json.display_name || "";
            let cleanAddress = displayName;
            if (json.address) {
              const parts = [
                json.address.road || json.address.pedestrian || json.address.suburb,
                json.address.village || json.address.town || json.address.city,
                json.address.state_district || json.address.county,
              ].filter(Boolean);
              if (parts.length > 0) {
                cleanAddress = parts.join(", ");
              }
            }
            if (cleanAddress) {
              finalFormatted = `${cleanAddress} (GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)})`;
            }
          } catch { }
        }

        if (!finalFormatted) {
          finalFormatted = `Pinned Delivery Location (GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        }

        const mapsUrl = `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
        setResolvedAddress(finalFormatted);
        onLocationSelect(finalFormatted, lat, lng, mapsUrl, isEligible, roadDist, transport.label, transport.fee);
      } catch {
        const straightDist = calculateDistanceKm(lat, lng);
        const outOfRadius = straightDist > MAX_DELIVERY_RADIUS_KM;
        const isEligible = !outOfRadius;
        const roadDist = Math.round(straightDist * 1.25 * 100) / 100;
        const transport = getTransportLevel(roadDist, straightDist);

        setDistanceFromHub(roadDist);
        setIsOutOfRadius(outOfRadius);
        setCurrentTransport(transport);
        updateMarkerVisual(outOfRadius, roadDist, transport.label);

        const mapsUrl = `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
        const fallback = `Pinned Delivery Location (GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        setResolvedAddress(fallback);
        onLocationSelect(fallback, lat, lng, mapsUrl, isEligible, roadDist, transport.label, transport.fee);
      } finally {
        setGeocoding(false);
      }
    },
    [onLocationSelect, updateMarkerVisual]
  );

  const handleLocationUpdateRef = useRef(handleLocationUpdate);
  useEffect(() => {
    handleLocationUpdateRef.current = handleLocationUpdate;
  });

  // Main Map Initializer: Tries Google Maps if API key is present; otherwise Leaflet/OSM
  useEffect(() => {
    let isMounted = true;
    const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    const initMap = async () => {
      const startLat = coords.lat;
      const startLng = coords.lng;
      const startDist = calculateDistanceKm(startLat, startLng);
      const startOutOfRadius = startDist > MAX_DELIVERY_RADIUS_KM;

      // ─── OPTION B HELPER: OPENSTREETMAP / LEAFLET FALLBACK ──────────────────
      const loadLeafletMap = async () => {
        setActiveEngine("leaflet");

        // 1. Inject Leaflet CSS
        if (!document.getElementById("leaflet-css")) {
          const link = document.createElement("link");
          link.id = "leaflet-css";
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
          document.head.appendChild(link);
        }

        // 2. Inject Leaflet JS
        if (!window.L) {
          if (!document.getElementById("leaflet-js")) {
            const script = document.createElement("script");
            script.id = "leaflet-js";
            script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
            script.async = true;
            document.body.appendChild(script);

            await new Promise<void>((resolve) => {
              script.onload = () => resolve();
            });
          } else {
            while (!window.L) {
              await new Promise((r) => setTimeout(r, 100));
            }
          }
        }

        if (!isMounted || !mapContainerRef.current || !window.L) return;

        if (!leafletMapRef.current) {
          const map = window.L.map(mapContainerRef.current, {
            center: [startLat, startLng],
            zoom: 14,
            zoomControl: true,
          });

          window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          }).addTo(map);

          // 6km Delivery Boundary Circle
          window.L.circle(CATERING_HUB, {
            radius: 6000,
            color: "#E36727",
            weight: 2,
            dashArray: "6, 6",
            fillColor: "#E36727",
            fillOpacity: 0.08,
          }).addTo(map);

          // Hub marker
          const hubIcon = window.L.divIcon({
            className: "leaflet-hub-marker",
            html: `
              <div style="background: #1a1614; color: #ffffff; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 800; border: 2px solid #E36727; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; gap: 5px; transform: translate(-50%, -50%);">
                <span style="color: #E36727;">🍳</span>
                <span>Handapangoda Hub</span>
              </div>
            `,
            iconSize: [140, 26],
            iconAnchor: [70, 13],
          });
          window.L.marker(CATERING_HUB, { icon: hubIcon, interactive: false }).addTo(map);

          // Draggable pin marker
          const customPinIcon = window.L.divIcon({
            className: "leaflet-custom-marker",
            html: createPinHtml(startOutOfRadius),
            iconSize: [40, 50],
            iconAnchor: [20, 50],
          });

          const marker = window.L.marker([startLat, startLng], {
            draggable: true,
            icon: customPinIcon,
          }).addTo(map);

          marker.bindTooltip(
            startOutOfRadius
              ? `⚠️ Out of 6km radius (${startDist.toFixed(2)} km) - Delivery Unavailable`
              : `📍 Pinned Doorstep (${startDist.toFixed(2)} km from Hub)`,
            { direction: "top", offset: [0, -50], permanent: false }
          );

          map.on("click", (e: any) => {
            const { lat, lng } = e.latlng;
            marker.setLatLng([lat, lng]);
            setCoords({ lat, lng });
            handleLocationUpdateRef.current(lat, lng);
          });

          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            setCoords({ lat: pos.lat, lng: pos.lng });
            handleLocationUpdateRef.current(pos.lat, pos.lng);
          });

          leafletMapRef.current = map;
          leafletMarkerRef.current = marker;
          setLoadingMap(false);
          handleLocationUpdateRef.current(startLat, startLng);
        }
      };

      // ─── OPTION A: GOOGLE MAPS API ──────────────────────────────────────────
      if (googleApiKey && googleApiKey.trim() !== "" && !window.__googleMapsAuthFailed) {
        let authFallbackTriggered = false;
        const initLeafletFallback = async () => {
          if (authFallbackTriggered || !isMounted) return;
          authFallbackTriggered = true;
          window.__googleMapsAuthFailed = true;
          googleMapRef.current = null;
          googleMarkerRef.current = null;
          if (mapContainerRef.current) {
            mapContainerRef.current.innerHTML = "";
          }
          await loadLeafletMap();
        };

        window.gm_authFailure = () => {
          console.warn("Google Maps authentication/billing failure detected, falling back to OpenStreetMap.");
          initLeafletFallback();
        };

        try {
          await loadGoogleMapsScript(googleApiKey);

          if (window.__googleMapsAuthFailed || !isMounted || !mapContainerRef.current || !window.google?.maps) {
            throw new Error("Google Maps unavailable");
          }

          setActiveEngine("google");

          // Initialize Google Map instance
          const map = new window.google.maps.Map(mapContainerRef.current, {
            center: { lat: startLat, lng: startLng },
            zoom: 14,
            mapTypeControl: true,
            mapTypeControlOptions: {
              style: window.google.maps.MapTypeControlStyle.DROPDOWN_MENU,
              position: window.google.maps.ControlPosition.TOP_RIGHT,
            },
            streetViewControl: false,
            fullscreenControl: true,
            zoomControl: true,
          });

          // Draw 6km boundary circle around Handapangoda Hub
          new window.google.maps.Circle({
            strokeColor: "#E36727",
            strokeOpacity: 0.85,
            strokeWeight: 2,
            fillColor: "#E36727",
            fillOpacity: 0.08,
            map,
            center: { lat: CATERING_HUB[0], lng: CATERING_HUB[1] },
            radius: 6000,
          });

          // Handapangoda Hub Marker
          new window.google.maps.Marker({
            position: { lat: CATERING_HUB[0], lng: CATERING_HUB[1] },
            map,
            title: "Handapangoda Hub Pick-up Counter",
            icon: {
              url: "https://maps.google.com/mapfiles/ms/icons/orange-dot.png",
            },
          });

          // User's Draggable Delivery Marker
          const marker = new window.google.maps.Marker({
            position: { lat: startLat, lng: startLng },
            map,
            draggable: true,
            title: "Drag to pin your exact doorstep",
            icon: {
              url: startOutOfRadius
                ? "https://maps.google.com/mapfiles/ms/icons/red-dot.png"
                : "https://maps.google.com/mapfiles/ms/icons/green-dot.png",
            },
          });

          marker.addListener("dragend", () => {
            const pos = marker.getPosition();
            if (pos) {
              const lat = pos.lat();
              const lng = pos.lng();
              setCoords({ lat, lng });
              handleLocationUpdateRef.current(lat, lng);
            }
          });

          map.addListener("click", (e: any) => {
            if (e.latLng) {
              const lat = e.latLng.lat();
              const lng = e.latLng.lng();
              marker.setPosition(e.latLng);
              setCoords({ lat, lng });
              handleLocationUpdateRef.current(lat, lng);
            }
          });

          // Google Places Autocomplete Search Box Integration
          if (autocompleteInputRef.current && window.google.maps.places) {
            const autocomplete = new window.google.maps.places.Autocomplete(autocompleteInputRef.current, {
              componentRestrictions: { country: "lk" }, // Sri Lanka restricted
              fields: ["geometry", "formatted_address", "name"],
            });

            autocomplete.addListener("place_changed", () => {
              const place = autocomplete.getPlace();
              if (place?.geometry?.location) {
                const lat = place.geometry.location.lat();
                const lng = place.geometry.location.lng();
                map.panTo({ lat, lng });
                map.setZoom(16);
                marker.setPosition({ lat, lng });
                setCoords({ lat, lng });
                handleLocationUpdateRef.current(lat, lng);
              }
            });
          }

          googleMapRef.current = map;
          googleMarkerRef.current = marker;
          setLoadingMap(false);
          handleLocationUpdateRef.current(startLat, startLng);
          return;
        } catch (err) {
          console.warn("Google Maps failed to load, falling back to OpenStreetMap:", err);
        }
      }

      // ─── OPTION B: OPENSTREETMAP / LEAFLET FALLBACK ─────────────────────────
      await loadLeafletMap();
    };

    initMap();

    return () => {
      isMounted = false;
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
      }
      googleMapRef.current = null;
      googleMarkerRef.current = null;
    };
  }, []);

  // Sync coords if initialLat/initialLng or zoneName change
  useEffect(() => {
    let targetLat = initialLat;
    let targetLng = initialLng;
    if (!targetLat || !targetLng) {
      const matched = findZoneCoordinates(zoneName);
      if (matched) {
        targetLat = matched[0];
        targetLng = matched[1];
      }
    }

    if (targetLat && targetLng) {
      if (coords.lat !== targetLat || coords.lng !== targetLng) {
        setCoords({ lat: targetLat, lng: targetLng });

        // Update Google Map
        if (googleMapRef.current && googleMarkerRef.current) {
          googleMapRef.current.panTo({ lat: targetLat, lng: targetLng });
          googleMarkerRef.current.setPosition({ lat: targetLat, lng: targetLng });
        }

        // Update Leaflet Map
        if (leafletMapRef.current && leafletMarkerRef.current) {
          leafletMapRef.current.setView([targetLat, targetLng], 14);
          leafletMarkerRef.current.setLatLng([targetLat, targetLng]);
        }

        handleLocationUpdateRef.current(targetLat, targetLng);
      }
    }
  }, [initialLat, initialLng, zoneName]);

  // GPS Auto-detect using browser Geolocation
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGpsError("Geolocation is not supported by your browser.");
      return;
    }

    setLocatingGps(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setCoords({ lat, lng });

        if (googleMapRef.current && googleMarkerRef.current) {
          googleMapRef.current.panTo({ lat, lng });
          googleMapRef.current.setZoom(16);
          googleMarkerRef.current.setPosition({ lat, lng });
        }

        if (leafletMapRef.current && leafletMarkerRef.current) {
          leafletMapRef.current.setView([lat, lng], 15);
          leafletMarkerRef.current.setLatLng([lat, lng]);
        }

        handleLocationUpdate(lat, lng);
        setLocatingGps(false);
      },
      (err) => {
        console.warn("GPS error:", err);
        setGpsError("Unable to retrieve GPS location. Please click on the map to pin manually.");
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Re-center on Catering Hub
  const handleResetToHub = () => {
    const [hubLat, hubLng] = CATERING_HUB;
    setCoords({ lat: hubLat, lng: hubLng });

    if (googleMapRef.current && googleMarkerRef.current) {
      googleMapRef.current.panTo({ lat: hubLat, lng: hubLng });
      googleMapRef.current.setZoom(14);
      googleMarkerRef.current.setPosition({ lat: hubLat, lng: hubLng });
    }

    if (leafletMapRef.current && leafletMarkerRef.current) {
      leafletMapRef.current.setView([hubLat, hubLng], 14);
      leafletMarkerRef.current.setLatLng([hubLat, hubLng]);
    }

    handleLocationUpdate(hubLat, hubLng);
  };

  const googleMapsLink = `https://maps.google.com/?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;

  return (
    <div className="space-y-3">
      {/* Header controls & GPS buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
        <div>
          <div className="flex items-center gap-2">
            <label className="block font-bold text-slate-800 dark:text-slate-200 uppercase text-xs">
              Pin Delivery Doorstep on Map *
            </label>
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              {activeEngine === "google" ? "⚡ Google Maps API" : "🗺️ OpenStreetMap"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Click map or drag pin to your gate. Delivery is supported within <strong>6.0 km</strong> from Handapangoda Hub.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locatingGps}
            className="px-3 py-1.5 bg-[#E36727]/10 hover:bg-[#E36727]/20 border border-[#E36727]/30 text-[#E36727] font-bold text-[11px] rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <i className={`fa-solid fa-location-crosshairs ${locatingGps ? "animate-spin" : ""}`}></i>
            <span>{locatingGps ? "Locating..." : "Auto-Detect My GPS"}</span>
          </button>
          <button
            type="button"
            onClick={handleResetToHub}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px] rounded-xl transition-all cursor-pointer"
            title="Reset to Catering Hub"
          >
            <i className="fa-solid fa-house"></i>
          </button>
        </div>
      </div>

      {/* Google Places Autocomplete Search Bar */}
      {activeEngine === "google" && (
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <i className="fa-solid fa-magnifying-glass text-xs"></i>
          </div>
          <input
            ref={autocompleteInputRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search doorstep or landmark on Google Maps (e.g. Arakawila road, Padukka, Horana)..."
            className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#1a1614] border border-amber-500/40 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#E36727] shadow-xs"
          />
        </div>
      )}

      {gpsError && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-2">
          <i className="fa-solid fa-triangle-exclamation"></i>
          <span>{gpsError}</span>
        </div>
      )}

      {/* Interactive Map Canvas Container */}
      <div className="relative w-full h-[290px] sm:h-[330px] rounded-2xl overflow-hidden border-2 border-amber-500/40 shadow-inner bg-slate-100 dark:bg-[#1a1614]">
        {loadingMap && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-100/90 dark:bg-[#1a1614]/90 backdrop-blur-xs">
            <div className="w-8 h-8 border-2 border-[#E36727] border-t-transparent rounded-full animate-spin mb-2"></div>
            <p className="text-xs font-bold text-slate-500">
              Loading {activeEngine === "google" ? "Google Maps" : "Interactive Map"}...
            </p>
          </div>
        )}

        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Floating Radius Status Overlay */}
        <div className="absolute top-2.5 right-2.5 z-400 bg-white/95 dark:bg-[#1a1614]/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 shadow-sm text-[10px] font-bold flex items-center gap-2 pointer-events-none">
          <span
            className={`w-2 h-2 rounded-full ${isOutOfRadius ? "bg-red-500 animate-ping" : "bg-emerald-500 animate-pulse"
              }`}
          ></span>
          <span className={isOutOfRadius ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}>
            {isOutOfRadius
              ? `Out of 6km (${distanceFromHub.toFixed(1)} km road dist)`
              : `Within 6km (${distanceFromHub.toFixed(1)} km road dist)`}
          </span>
        </div>

        {/* Floating 6km Circle Legend */}
        <div className="absolute bottom-2.5 left-2.5 z-400 bg-white/90 dark:bg-[#1a1614]/90 backdrop-blur-xs px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[9px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 pointer-events-none">
          <span className="w-3 h-0.5 border-t-2 border-dashed border-[#E36727]"></span>
          <span>Dashed Line: 6km Express Delivery Zone</span>
        </div>
      </div>

      {/* NOTICE 1: OUT OF 6KM RADIUS NOTICE (MANDATORY REQUIREMENT) */}
      {isOutOfRadius && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 shadow-md space-y-2 animate-in fade-in duration-200">
          <div className="flex items-start gap-2.5">
            <i className="fa-solid fa-circle-xmark text-red-600 text-lg mt-0.5 shrink-0"></i>
            <div className="space-y-1">
              <h4 className="font-extrabold text-xs uppercase tracking-wider text-red-700 dark:text-red-300">
                You are in out of 6km radius, Delivery unavailable
              </h4>
              <p className="text-[11px] text-red-600/90 dark:text-red-400 leading-relaxed font-medium">
                Your pinned GPS location is <strong>{distanceFromHub.toFixed(2)} km actual road distance</strong> from our Handapangoda Hub. Our express delivery is strictly limited to locations within <strong>6.0 km</strong> to guarantee hot and fresh food.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-red-200 dark:border-red-900/60">
            <button
              type="button"
              onClick={handleResetToHub}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-xs"
            >
              <i className="fa-solid fa-house"></i>
              <span>Pin Inside 6km Hub Area</span>
            </button>
            <span className="text-[11px] text-red-500 font-semibold">
              or switch order type to <strong>Takeaway Pick-up</strong> below.
            </span>
          </div>
        </div>
      )}

      {/* NOTICE 2: WITHIN 6KM RADIUS SUCCESS BADGE (MANDATORY REQUIREMENT) */}
      {!isOutOfRadius && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between shadow-xs flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-circle-check text-emerald-500 text-base"></i>
            <span>
              GPS Road Distance Verified: <strong>{distanceFromHub.toFixed(2)} km</strong> • {currentTransport?.label}
            </span>
          </div>
          <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            Rs. {currentTransport?.fee.toFixed(2)} Delivery Fee
          </span>
        </div>
      )}

      {/* Pinned Address Details Box */}
      <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#26201d] border border-slate-200 dark:border-white/10 text-xs space-y-1.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-location-dot text-[#E36727] text-base"></i>
            <span className="font-extrabold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
              Pinned Doorstep Address
            </span>
          </div>

          <a
            href={googleMapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E36727] hover:underline cursor-pointer"
          >
            <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
            <span>Open in Google Maps</span>
          </a>
        </div>

        <p className="text-slate-800 dark:text-slate-200 font-semibold leading-relaxed pl-6">
          {geocoding ? (
            <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <span className="w-3 h-3 border-2 border-amber-500 border-t-transparent rounded-full animate-spin inline-block"></span>
              Fetching doorstep address from GPS...
            </span>
          ) : (
            resolvedAddress || `Coordinates: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
          )}
        </p>

        <div className="pl-6 pt-1 text-[11px] text-slate-400 flex items-center gap-3 flex-wrap">
          <span>Lat: {coords.lat.toFixed(5)}</span>
          <span>•</span>
          <span>Lng: {coords.lng.toFixed(5)}</span>
          <span>•</span>
          <span className={isOutOfRadius ? "text-red-500 font-bold" : "text-emerald-500 font-bold"}>
            Road Distance: {distanceFromHub.toFixed(2)} km {currentTransport ? `(${currentTransport.label})` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
