import { useCallback, useState } from "react";
import { GoogleMap, useJsApiLoader, Marker, Polyline } from "@react-google-maps/api";
import {
  GOOGLE_MAP_EMBED_OPTIONS,
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_SCRIPT_ID,
  ISRAEL_LAT_LNG_BOUNDS,
  isLatLngInIsrael,
} from "@/lib/googleMapsLoader";
import { LocationPicker } from "@/components/LocationPicker";
import { listingCityPart } from "@/lib/localizedListingCopy";
import { Loader2 } from "lucide-react";

const mapContainerStyle = {
  width: "100%",
  height: "280px",
};

const defaultCenter = {
  lat: 32.0853,
  lng: 34.7818,
};

interface LocationValue {
  address: string;
  lat?: number;
  lng?: number;
}

interface DualLocationPickerProps {
  fromLabel: string;
  toLabel: string;
  fromValue: LocationValue;
  toValue: LocationValue;
  onFromChange: (value: LocationValue) => void;
  onToChange: (value: LocationValue) => void;
  fromPlaceholder?: string;
  toPlaceholder?: string;
  requireSelection?: boolean;
  citiesOnly?: boolean;
  hideSharedMap?: boolean;
}

export function DualLocationPicker({
  fromLabel,
  toLabel,
  fromValue,
  toValue,
  onFromChange,
  onToChange,
  fromPlaceholder,
  toPlaceholder,
  requireSelection = true,
  citiesOnly = false,
  hideSharedMap = false,
}: DualLocationPickerProps) {
  const [activeInput, setActiveInput] = useState<"from" | "to">("from");

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    id: GOOGLE_MAPS_SCRIPT_ID,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const getMapCenter = () => {
    if (fromValue.lat && fromValue.lng && toValue.lat && toValue.lng) {
      return {
        lat: (fromValue.lat + toValue.lat) / 2,
        lng: (fromValue.lng + toValue.lng) / 2,
      };
    }
    if (fromValue.lat && fromValue.lng)
      return { lat: fromValue.lat, lng: fromValue.lng };
    if (toValue.lat && toValue.lng)
      return { lat: toValue.lat, lng: toValue.lng };
    return defaultCenter;
  };

  const handleMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const lat = e.latLng.lat();
      const lng = e.latLng.lng();
      if (!isLatLngInIsrael(lat, lng)) return;

      const geocoder = new google.maps.Geocoder();
      geocoder.geocode(
        { location: { lat, lng }, componentRestrictions: { country: "IL" } },
        (results, status) => {
          const rawAddress =
            status === "OK" && results?.[0]
              ? results[0].formatted_address
              : `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
          const locationData = {
            address: citiesOnly
              ? listingCityPart(rawAddress) || rawAddress
              : rawAddress,
            lat,
            lng,
          };
          if (activeInput === "from") onFromChange(locationData);
          else onToChange(locationData);
        },
      );
    },
    [activeInput, citiesOnly, onFromChange, onToChange],
  );

  const pathCoordinates =
    fromValue.lat && fromValue.lng && toValue.lat && toValue.lng
      ? [
          { lat: fromValue.lat, lng: fromValue.lng },
          { lat: toValue.lat, lng: toValue.lng },
        ]
      : [];

  const fieldClass =
    "h-12 rounded-xl border-input bg-muted/40 text-sm font-medium dark:bg-zinc-800/60";

  return (
    <div className="space-y-4">
      <div onFocusCapture={() => setActiveInput("from")}>
        <LocationPicker
          label={fromLabel}
          labelClassName="text-[13px] font-bold text-foreground"
          inputClassName={fieldClass}
          placeholder={
            fromPlaceholder ||
            (citiesOnly ? "Search for a city" : "Search a pickup address in Israel")
          }
          value={fromValue}
          onChange={onFromChange}
          requireSelection={requireSelection}
          citiesOnly={citiesOnly}
          hideMap
        />
      </div>

      <div onFocusCapture={() => setActiveInput("to")}>
        <LocationPicker
          label={toLabel}
          labelClassName="text-[13px] font-bold text-foreground"
          inputClassName={fieldClass}
          placeholder={
            toPlaceholder ||
            (citiesOnly ? "Search for a city" : "Search a delivery address in Israel")
          }
          value={toValue}
          onChange={onToChange}
          requireSelection={requireSelection}
          citiesOnly={citiesOnly}
          hideMap
        />
      </div>

      {hideSharedMap ? null : loadError ? (
        <p className="text-xs text-destructive">Error loading Google Maps</p>
      ) : !isLoaded ? (
        <div className="flex items-center gap-2 rounded-lg border p-3">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm text-muted-foreground">Loading map…</span>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border">
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={getMapCenter()}
            zoom={fromValue.lat && toValue.lat ? 12 : 11}
            onClick={handleMapClick}
            options={{
              ...GOOGLE_MAP_EMBED_OPTIONS,
              restriction: {
                latLngBounds: ISRAEL_LAT_LNG_BOUNDS,
                strictBounds: false,
              },
              streetViewControl: false,
              mapTypeControl: false,
              fullscreenControl: false,
            }}
          >
            {fromValue.lat && fromValue.lng ? (
              <Marker
                position={{ lat: fromValue.lat, lng: fromValue.lng }}
                icon={{
                  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
                      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="56" viewBox="0 0 40 56">
                        <path d="M20 0C8.954 0 0 8.954 0 20c0 14 20 36 20 36s20-22 20-36C40 8.954 31.046 0 20 0z" fill="#22c55e"/>
                        <circle cx="20" cy="20" r="12" fill="white"/>
                        <text x="20" y="27" font-family="Arial, sans-serif" font-size="18" font-weight="bold" text-anchor="middle" fill="#22c55e">A</text>
                      </svg>
                    `)}`,
                  scaledSize: new google.maps.Size(40, 56),
                  anchor: new google.maps.Point(20, 56),
                }}
              />
            ) : null}
            {toValue.lat && toValue.lng ? (
              <Marker
                position={{ lat: toValue.lat, lng: toValue.lng }}
                icon={{
                  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
                      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="56" viewBox="0 0 40 56">
                        <path d="M20 0C8.954 0 0 8.954 0 20c0 14 20 36 20 36s20-22 20-36C40 8.954 31.046 0 20 0z" fill="#ef4444"/>
                        <circle cx="20" cy="20" r="12" fill="white"/>
                        <text x="20" y="27" font-family="Arial, sans-serif" font-size="18" font-weight="bold" text-anchor="middle" fill="#ef4444">B</text>
                      </svg>
                    `)}`,
                  scaledSize: new google.maps.Size(40, 56),
                  anchor: new google.maps.Point(20, 56),
                }}
              />
            ) : null}
            {pathCoordinates.length === 2 ? (
              <Polyline
                path={pathCoordinates}
                options={{
                  strokeColor: "#3b82f6",
                  strokeOpacity: 0.8,
                  strokeWeight: 3,
                }}
              />
            ) : null}
          </GoogleMap>
          <p className="bg-muted px-3 py-2 text-xs text-muted-foreground">
            Tap{" "}
            <span className={activeInput === "from" ? "font-semibold text-emerald-600" : "font-semibold text-rose-600"}>
              {activeInput === "from" ? "pickup (A)" : "delivery (B)"}
            </span>
            , then pick from the list or tap the map. Places are limited to Israel.
          </p>
        </div>
      )}
    </div>
  );
}
