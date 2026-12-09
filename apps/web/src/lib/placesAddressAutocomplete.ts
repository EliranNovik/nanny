export type AddressSuggestion = {
  id: string;
  label: string;
  mainText?: string;
  secondaryText?: string;
  placePrediction?: google.maps.places.PlacePrediction;
  legacyPlaceId?: string;
  lat?: number;
  lng?: number;
  source?: "search" | "recent";
};

export type ResolvedAddress = {
  address: string;
  lat: number;
  lng: number;
};

type PlacesDataLibrary = {
  AutocompleteSuggestion: typeof google.maps.places.AutocompleteSuggestion;
  AutocompleteSessionToken: typeof google.maps.places.AutocompleteSessionToken;
};

async function loadPlacesDataLibrary(): Promise<PlacesDataLibrary | null> {
  if (typeof google === "undefined" || !google.maps?.importLibrary) return null;
  try {
    return (await google.maps.importLibrary("places")) as PlacesDataLibrary;
  } catch {
    return null;
  }
}

export async function createAddressAutocompleteSessionToken(): Promise<
  google.maps.places.AutocompleteSessionToken | null
> {
  const lib = await loadPlacesDataLibrary();
  if (!lib) return null;
  return new lib.AutocompleteSessionToken();
}

export type AddressSuggestionOptions = {
  citiesOnly?: boolean;
};

export async function fetchAddressSuggestions(
  input: string,
  sessionToken: google.maps.places.AutocompleteSessionToken | null,
  options?: AddressSuggestionOptions,
): Promise<AddressSuggestion[]> {
  const trimmed = input.trim();
  if (!trimmed) return [];

  const lib = await loadPlacesDataLibrary();
  if (lib?.AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
    try {
      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        includedRegionCodes: ["il"],
      };
      if (options?.citiesOnly) {
        request.includedPrimaryTypes = ["locality"];
      }
      if (sessionToken) {
        request.sessionToken = sessionToken;
      }

      const { suggestions } =
        await lib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

      return suggestions.flatMap((suggestion, index) => {
        const prediction = suggestion.placePrediction;
        if (!prediction) return [];
        const label = prediction.text?.toString?.() ?? "";
        if (!label) return [];
        const named = prediction as {
          mainText?: { toString(): string };
          secondaryText?: { toString(): string };
        };
        const mainText = named.mainText?.toString?.() || undefined;
        const secondaryText = named.secondaryText?.toString?.() || undefined;
        return [
          {
            id: prediction.placeId ?? `suggestion-${index}`,
            label,
            mainText,
            secondaryText,
            placePrediction: prediction,
          },
        ];
      });
    } catch (error) {
      console.warn("[placesAddressAutocomplete] new API failed, falling back", error);
    }
  }

  if (!google.maps.places?.AutocompleteService) return [];

  return new Promise((resolve) => {
    const service = new google.maps.places.AutocompleteService();
    service.getPlacePredictions(
      {
        input: trimmed,
        componentRestrictions: { country: "il" },
        ...(options?.citiesOnly ? { types: ["(cities)"] } : {}),
      },
      (predictions, status) => {
        if (status !== google.maps.places.PlacesServiceStatus.OK || !predictions) {
          resolve([]);
          return;
        }
        resolve(
          predictions.map((prediction) => ({
            id: prediction.place_id,
            label: prediction.description,
            mainText: prediction.structured_formatting?.main_text,
            secondaryText: prediction.structured_formatting?.secondary_text,
            legacyPlaceId: prediction.place_id,
          })),
        );
      },
    );
  });
}

async function resolveNewPlacePrediction(
  placePrediction: google.maps.places.PlacePrediction,
): Promise<ResolvedAddress | null> {
  const place = placePrediction.toPlace();
  await place.fetchFields({
    fields: ["formattedAddress", "location", "displayName"],
  });
  const location = place.location;
  if (!location) return null;
  const address =
    place.formattedAddress?.trim() ||
    place.displayName?.trim() ||
    placePrediction.text?.toString?.() ||
    "";
  if (!address) return null;
  return {
    address,
    lat: location.lat(),
    lng: location.lng(),
  };
}

async function resolveLegacyPlaceId(placeId: string): Promise<ResolvedAddress | null> {
  if (!google.maps.places?.PlacesService) return null;

  return new Promise((resolve) => {
    const host = document.createElement("div");
    const service = new google.maps.places.PlacesService(host);
    service.getDetails(
      {
        placeId,
        fields: ["formatted_address", "geometry", "name"],
      },
      (place, status) => {
        if (
          status !== google.maps.places.PlacesServiceStatus.OK ||
          !place?.geometry?.location
        ) {
          resolve(null);
          return;
        }
        resolve({
          address:
            place.formatted_address?.trim() ||
            place.name?.trim() ||
            "",
          lat: place.geometry.location.lat(),
          lng: place.geometry.location.lng(),
        });
      },
    );
  });
}

export async function resolveAddressSuggestion(
  suggestion: AddressSuggestion,
): Promise<ResolvedAddress | null> {
  if (
    typeof suggestion.lat === "number" &&
    Number.isFinite(suggestion.lat) &&
    typeof suggestion.lng === "number" &&
    Number.isFinite(suggestion.lng)
  ) {
    return {
      address: suggestion.label,
      lat: suggestion.lat,
      lng: suggestion.lng,
    };
  }
  if (suggestion.placePrediction) {
    return resolveNewPlacePrediction(suggestion.placePrediction);
  }
  if (suggestion.legacyPlaceId) {
    return resolveLegacyPlaceId(suggestion.legacyPlaceId);
  }
  return null;
}
