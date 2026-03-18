import { useEffect, useRef } from "react";

type MapPickerProps = {
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
};

export function MapPicker({ lat, lng, onChange }: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Using any to avoid type issues with no tsconfig
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  const defaultLat = lat ? parseFloat(lat) : 20.5937;
  const defaultLng = lng ? parseFloat(lng) : 78.9629; // centre of India

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let cancelled = false;

    import("leaflet").then((L: any) => {
      if (cancelled || !containerRef.current) return;

      // Fix broken default marker icons in bundler environments
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png"
      });

      const map = L.map(containerRef.current, {
        center: [defaultLat, defaultLng],
        zoom: lat ? 14 : 5,
        zoomControl: true
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(map);

      // Place initial pin if coords are already set
      if (lat && lng) {
        const parsedLat = parseFloat(lat);
        const parsedLng = parseFloat(lng);
        if (isFinite(parsedLat) && isFinite(parsedLng)) {
          const m = L.marker([parsedLat, parsedLng], { draggable: true }).addTo(map);
          m.on("dragend", () => {
            const pos = m.getLatLng();
            onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
          });
          markerRef.current = m;
        }
      }

      // Click anywhere on map to place / move pin
      map.on("click", (e: any) => {
        const { lat: clickLat, lng: clickLng } = e.latlng;
        onChange(clickLat.toFixed(6), clickLng.toFixed(6));

        if (markerRef.current) {
          markerRef.current.setLatLng([clickLat, clickLng]);
        } else {
          const m = L.marker([clickLat, clickLng], { draggable: true }).addTo(map);
          m.on("dragend", () => {
            const pos = m.getLatLng();
            onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
          });
          markerRef.current = m;
        }
      });

      mapRef.current = map;
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []); // run once on mount

  // When external lat/lng changes (e.g. GPS button), fly map there and move pin
  useEffect(() => {
    if (!mapRef.current || !lat || !lng) return;
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (!isFinite(parsedLat) || !isFinite(parsedLng)) return;

    import("leaflet").then((L: any) => {
      if (!mapRef.current) return;
      mapRef.current.setView([parsedLat, parsedLng], Math.max(mapRef.current.getZoom(), 14), { animate: true });

      if (markerRef.current) {
        markerRef.current.setLatLng([parsedLat, parsedLng]);
      } else {
        const m = L.marker([parsedLat, parsedLng], { draggable: true }).addTo(mapRef.current);
        m.on("dragend", () => {
          const pos = m.getLatLng();
          onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
        });
        markerRef.current = m;
      }
    });
  }, [lat, lng]);

  return <div ref={containerRef} className="map-picker" />;
}
