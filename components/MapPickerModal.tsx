"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations, useLocale } from "next-intl";
import { X, Loader2, MapPin, Check, Shuffle } from "lucide-react";
import CITIES, { CITIES_EN } from "@/lib/cities";
import { usePickerWheel } from "@/components/gacha";

interface MapPickerModalProps {
  onClose: () => void;
  onSelect: (city: string) => void;
}

const DEFAULT_CENTER: L.LatLngExpression = [40.4168, -3.7038];
const DEFAULT_ZOOM = 5;

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

const NOMINATIM_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Huntly/1.0 (https://tryhuntly.com)",
};

function createMarkerIcon(pulse = false) {
  return L.divIcon({
    className: pulse ? "huntly-marker-pulse" : "",
    html: `<div class="huntly-marker-wrap">
      <div class="huntly-marker-ring"></div>
      <div class="huntly-marker-dot"></div>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function formatAddress(addr: Record<string, string>): string {
  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.suburb ||
    addr.county ||
    "";
  const country = addr.country || "";
  if (city && country) return `${city}, ${country}`;
  return city || country || "";
}

async function forwardGeocode(
  query: string,
  lang: string
): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`,
      { headers: { ...NOMINATIM_HEADERS, "Accept-Language": lang } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.[0]) return null;
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch {
    return null;
  }
}

function flyToAsync(
  map: L.Map,
  center: L.LatLngExpression,
  zoom: number,
  duration: number
): Promise<void> {
  map.flyTo(center, zoom, { duration, easeLinearity: 0.22 });
  return new Promise((resolve) => {
    window.setTimeout(resolve, duration * 1000 + 80);
  });
}

export default function MapPickerModal({ onClose, onSelect }: MapPickerModalProps) {
  const t = useTranslations("mapPicker");
  const locale = useLocale();
  const lang = locale.startsWith("en") ? "en" : "es";
  const cityPool = locale.startsWith("en") ? CITIES_EN : CITIES;

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const teleportingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [teleporting, setTeleporting] = useState(false);
  const [warpCity, setWarpCity] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [landPulse, setLandPulse] = useState(false);
  const [pendingCity, setPendingCity] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "hint" | "error">("hint");

  const setMarkerAt = useCallback((lat: number, lng: number, pulse = false) => {
    const map = mapRef.current;
    if (!map) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setIcon(createMarkerIcon(pulse));
    } else {
      markerRef.current = L.marker([lat, lng], { icon: createMarkerIcon(pulse) }).addTo(map);
    }
  }, []);

  const reverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      setLoading(true);
      setPendingCity(null);
      setStatus("hint");

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`,
          { headers: { ...NOMINATIM_HEADERS, "Accept-Language": lang } }
        );
        if (!res.ok) throw new Error("geocode failed");
        const data = await res.json();
        const result = formatAddress(data.address || {});
        if (result.trim()) {
          setPendingCity(result);
          setStatus("hint");
        } else {
          setStatus("error");
        }
      } catch {
        setStatus("error");
      } finally {
        setLoading(false);
      }
    },
    [lang]
  );

  const teleportTo = useCallback(
    async (cityLabel: string, lat: number, lng: number) => {
      const map = mapRef.current;
      if (!map || teleportingRef.current) return;

      teleportingRef.current = true;
      setTeleporting(true);
      setWarpCity(cityLabel);
      setFlash(true);
      setLoading(true);
      setStatus("hint");

      try {
        await flyToAsync(map, map.getCenter(), 3, 0.65);
        setFlash(false);
        await flyToAsync(map, [lat, lng], 13, 2.1);
        setMarkerAt(lat, lng, true);
        setPendingCity(cityLabel);
        setLandPulse(true);
        window.setTimeout(() => setLandPulse(false), 1400);
      } finally {
        setFlash(false);
        setTeleporting(false);
        setWarpCity(null);
        setLoading(false);
        teleportingRef.current = false;
      }
    },
    [setMarkerAt]
  );

  const teleportToCity = useCallback(
    async (preferredCity?: string) => {
      if (teleportingRef.current) return;

      let coords: { lat: number; lng: number } | null = null;
      let city = preferredCity ?? "";

      for (let i = 0; i < 4 && !coords; i++) {
        if (!city) {
          city = cityPool[Math.floor(Math.random() * cityPool.length)]!;
        }
        coords = await forwardGeocode(city, lang);
        if (!coords && preferredCity) city = "";
      }

      if (!coords) {
        setStatus("error");
        return;
      }

      await teleportTo(city, coords.lat, coords.lng);
    },
    [cityPool, lang, teleportTo]
  );

  const randomPicker = usePickerWheel({
    pool: cityPool,
    onComplete: (picked) => {
      void teleportToCity(picked);
    },
    format: (c) => c.split(",")[0]?.trim() ?? c,
    sequenceLength: 36,
  });

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      if (teleportingRef.current) return;
      const map = mapRef.current;
      if (!map) return;

      setMarkerAt(lat, lng, false);
      map.flyTo([lat, lng], Math.max(map.getZoom(), 11), { duration: 0.75, easeLinearity: 0.3 });
      void reverseGeocode(lat, lng);
    },
    [reverseGeocode, setMarkerAt]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
    });

    maplibreGL({ style: MAP_STYLE_URL }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    map.on("click", (e) => {
      handleMapClick(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;

    void (async () => {
      try {
        const geo = await fetch("https://ipapi.co/json/");
        const d = await geo.json();
        if (d.latitude && d.longitude && mapRef.current) {
          mapRef.current.setView([d.latitude, d.longitude], 7, { animate: false });
        }
      } catch {
        /* default */
      }
    })();

    const sizeTimer = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(sizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [handleMapClick]);

  const handleConfirm = () => {
    if (!pendingCity) return;
    onSelect(pendingCity);
    onClose();
  };

  const statusText = teleporting
    ? t("teleporting", { city: warpCity ?? "…" })
    : loading
    ? t("detecting")
    : status === "error"
    ? t("noCity")
    : pendingCity
    ? pendingCity
    : t("hint");

  return (
    <>
      <style>{`
        .huntly-marker-wrap {
          position: relative;
          width: 32px;
          height: 32px;
        }
        .huntly-marker-dot {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 14px;
          height: 14px;
          margin: -7px 0 0 -7px;
          border-radius: 50%;
          background: #818cf8;
          border: 3px solid #fff;
          box-shadow: 0 0 12px rgba(99,102,241,0.9);
          z-index: 2;
        }
        .huntly-marker-ring {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 28px;
          height: 28px;
          margin: -14px 0 0 -14px;
          border-radius: 50%;
          border: 2px solid rgba(129,140,248,0.5);
          animation: huntly-ring 2s ease-out infinite;
        }
        .huntly-marker-pulse .huntly-marker-ring {
          animation: huntly-ring-land 0.9s ease-out 3;
        }
        @keyframes huntly-ring {
          0% { transform: scale(0.5); opacity: 1; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        @keyframes huntly-ring-land {
          0% { transform: scale(0.3); opacity: 1; border-color: rgba(167,139,250,0.9); }
          100% { transform: scale(2.5); opacity: 0; }
        }
        .huntly-map-vignette {
          pointer-events: none;
          background: radial-gradient(ellipse 85% 75% at 50% 50%, transparent 40%, rgba(8,8,14,0.55) 100%);
        }
        .huntly-warp-flash {
          animation: huntly-flash 0.55s ease-out forwards;
        }
        @keyframes huntly-flash {
          0% { opacity: 0; }
          25% { opacity: 0.85; }
          100% { opacity: 0; }
        }
        .huntly-land-pulse {
          animation: huntly-land 1.2s ease-out forwards;
        }
        @keyframes huntly-land {
          0% { transform: scale(0.6); opacity: 0.7; }
          50% { transform: scale(1.15); opacity: 0.35; }
          100% { transform: scale(1.6); opacity: 0; }
        }
      `}</style>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget && !teleporting) onClose();
        }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-picker-title"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-float sm:rounded-[28px]"
        >
          <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
            <div className="min-w-0">
              <h2 id="map-picker-title" className="font-display text-xl font-medium text-ink">
                {t("title")}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">{t("subtitle")}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={teleporting}
              aria-label={t("cancel")}
              className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-surface-raised hover:text-ink disabled:opacity-40"
            >
              <X className="h-[18px] w-[18px]" aria-hidden />
            </button>
          </div>

          <div className="relative mx-4 overflow-hidden rounded-[20px] sm:mx-6">
            <div
              ref={mapContainerRef}
              className="z-0 h-[min(50vh,400px)] min-h-[260px] w-full bg-canvas [&_.leaflet-control-attribution]:!text-[9px]"
            />

            <AnimatePresence>
              {flash && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 z-[450] bg-accent/10"
                />
              )}
            </AnimatePresence>

            <AnimatePresence>
              {landPulse && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center motion-reduce:hidden"
                >
                  <div className="huntly-land-pulse h-32 w-32 rounded-full border-2 border-accent/60" />
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {teleporting && warpCity && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="pointer-events-none absolute left-1/2 top-4 z-[500] -translate-x-1/2 rounded-full bg-surface px-4 py-2 shadow-float"
                >
                  <p className="flex items-center gap-2 whitespace-nowrap text-sm text-ink">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />
                    {t("teleporting", { city: warpCity })}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="absolute bottom-3 left-1/2 z-[500] flex -translate-x-1/2 flex-col items-center gap-2">
              <AnimatePresence>
                {randomPicker.isScanning && randomPicker.wheelLabels.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="min-w-[140px] rounded-[14px] bg-surface px-3 py-2 text-center shadow-float"
                  >
                    <p className="max-w-[160px] truncate text-sm text-ink">
                      {randomPicker.wheelLabels[randomPicker.wheelIndex]}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={() => randomPicker.roll()}
                disabled={teleporting || loading || randomPicker.isActive}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm text-ink shadow-float transition-colors duration-150 hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Shuffle className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
                <span className="max-w-[140px] truncate">{t("random")}</span>
              </button>
            </div>
          </div>

          <div className="flex min-h-[48px] items-center gap-2 px-5 py-3 sm:px-7" role="status" aria-live="polite">
            <MapPin className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
            <p
              className={`flex items-center gap-2 truncate text-sm ${
                pendingCity && !teleporting
                  ? "text-ink"
                  : status === "error"
                  ? "text-warning"
                  : "text-ink-muted"
              }`}
            >
              {!teleporting && loading && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" aria-hidden />
              )}
              {statusText}
            </p>
          </div>

          <div className="flex items-center gap-2 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:px-7 sm:pb-6">
            <button
              type="button"
              onClick={onClose}
              disabled={teleporting}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[14px] bg-surface-raised text-sm text-ink transition-colors duration-150 hover:bg-line disabled:opacity-40"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!pendingCity || loading || teleporting}
              className="inline-flex min-h-12 flex-[1.2] items-center justify-center gap-2 rounded-[14px] bg-accent text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4" aria-hidden />
              {t("confirm")}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </>
  );
}
