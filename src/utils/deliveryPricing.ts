import { calculateDistanceKm, isValidPinCode } from '../data/indiaLocations';
import type { PlatformSettings, Product } from '../types';

export type DeliveryZone = 'local' | 'nearby_district' | 'other_district' | 'long_distance';

export interface DeliveryRateCard {
  localFee: number;
  nearbyDistrictFee: number;
  otherDistrictFee: number;
  longDistanceFee: number;
  weightChargePerKg: number;
  freeDeliveryThreshold: number;
  taxPercent: number;
  localEtaDays: number;
  nearbyEtaDays: number;
  otherEtaDays: number;
  longDistanceEtaDays: number;
  unavailablePrefixes: string[];
}

export interface DeliveryCalculationInput {
  items: Array<{ product: Product; quantity: number }>;
  pinCode: string;
  customerState?: string;
  customerDistrict?: string;
  customerCoords?: { lat: number; lng: number } | null;
  settings: PlatformSettings;
}

export interface DeliveryCalculationResult {
  pinValid: boolean;
  deliverable: boolean;
  unavailableReason: string;
  zone: DeliveryZone;
  zoneLabel: string;
  baseFee: number;
  weightSurcharge: number;
  totalWeightKg: number;
  deliveryFee: number;
  freeDeliveryApplied: boolean;
  freeDeliveryThreshold: number;
  amountToFreeDelivery: number;
  estimatedDeliveryDate: string;
  estimatedDays: number;
  distanceKm: number | null;
  taxPercent: number;
  taxAmount: number;
}

export const DEFAULT_DELIVERY_RATES: DeliveryRateCard = {
  localFee: 30,
  nearbyDistrictFee: 50,
  otherDistrictFee: 80,
  longDistanceFee: 120,
  weightChargePerKg: 5,
  freeDeliveryThreshold: 800,
  taxPercent: 0,
  localEtaDays: 1,
  nearbyEtaDays: 2,
  otherEtaDays: 4,
  longDistanceEtaDays: 6,
  unavailablePrefixes: [],
};

const ZONE_RANK: Record<DeliveryZone, number> = {
  local: 1,
  nearby_district: 2,
  other_district: 3,
  long_distance: 4,
};

export const DELIVERY_ZONE_LABELS: Record<DeliveryZone, string> = {
  local: 'Local Delivery',
  nearby_district: 'Nearby District',
  other_district: 'Other District',
  long_distance: 'Long-Distance Delivery',
};

export function getEffectiveDeliveryRates(settings: PlatformSettings): DeliveryRateCard {
  const prefixesRaw = (settings.deliveryUnavailablePrefixes || '').trim();
  const unavailablePrefixes = prefixesRaw
    ? prefixesRaw
        .split(',')
        .map((p) => p.replace(/\D/g, '').trim())
        .filter((p) => p.length >= 2 && p.length <= 6)
    : [];

  return {
    localFee:
      typeof settings.localDeliveryFee === 'number' && settings.localDeliveryFee >= 0
        ? settings.localDeliveryFee
        : DEFAULT_DELIVERY_RATES.localFee,
    nearbyDistrictFee:
      typeof settings.nearbyDistrictFee === 'number' && settings.nearbyDistrictFee >= 0
        ? settings.nearbyDistrictFee
        : DEFAULT_DELIVERY_RATES.nearbyDistrictFee,
    otherDistrictFee:
      typeof settings.otherDistrictFee === 'number' && settings.otherDistrictFee >= 0
        ? settings.otherDistrictFee
        : settings.deliveryFee || DEFAULT_DELIVERY_RATES.otherDistrictFee,
    longDistanceFee:
      typeof settings.longDistanceFee === 'number' && settings.longDistanceFee >= 0
        ? settings.longDistanceFee
        : DEFAULT_DELIVERY_RATES.longDistanceFee,
    weightChargePerKg:
      typeof settings.weightChargePerKg === 'number' && settings.weightChargePerKg >= 0
        ? settings.weightChargePerKg
        : DEFAULT_DELIVERY_RATES.weightChargePerKg,
    freeDeliveryThreshold:
      typeof settings.freeDeliveryThreshold === 'number' && settings.freeDeliveryThreshold >= 0
        ? settings.freeDeliveryThreshold
        : DEFAULT_DELIVERY_RATES.freeDeliveryThreshold,
    taxPercent:
      typeof settings.taxPercent === 'number' && settings.taxPercent >= 0 && settings.taxPercent <= 28
        ? settings.taxPercent
        : DEFAULT_DELIVERY_RATES.taxPercent,
    localEtaDays:
      typeof settings.localEtaDays === 'number' && settings.localEtaDays >= 1
        ? settings.localEtaDays
        : DEFAULT_DELIVERY_RATES.localEtaDays,
    nearbyEtaDays:
      typeof settings.nearbyEtaDays === 'number' && settings.nearbyEtaDays >= 1
        ? settings.nearbyEtaDays
        : DEFAULT_DELIVERY_RATES.nearbyEtaDays,
    otherEtaDays:
      typeof settings.otherEtaDays === 'number' && settings.otherEtaDays >= 1
        ? settings.otherEtaDays
        : DEFAULT_DELIVERY_RATES.otherEtaDays,
    longDistanceEtaDays:
      typeof settings.longDistanceEtaDays === 'number' && settings.longDistanceEtaDays >= 1
        ? settings.longDistanceEtaDays
        : DEFAULT_DELIVERY_RATES.longDistanceEtaDays,
    unavailablePrefixes,
  };
}

export function estimateItemWeightKg(unit: string, quantity: number): number {
  const u = (unit || '').trim().toLowerCase();
  const safeQty = Math.max(0, quantity);
  if (u === 'gram' || u === 'gm' || u === 'g' || u === 'grams') return safeQty * 0.001;
  if (u === 'quintal' || u === 'qtl') return safeQty * 100;
  if (u === 'packet' || u === 'piece' || u === 'bunch' || u === 'dozen' || u === 'box') {
    return safeQty * 0.5;
  }
  // kg, litre, ml fallback
  if (u === 'ml') return safeQty * 0.001;
  return safeQty * 1;
}

function classifyZoneForProduct(
  product: Product,
  cleanPin: string,
  customerState: string,
  customerDistrict: string,
  customerCoords?: { lat: number; lng: number } | null
): { zone: DeliveryZone; distanceKm: number | null } {
  let distanceKm: number | null = null;
  if (
    customerCoords &&
    typeof product.latitude === 'number' &&
    typeof product.longitude === 'number'
  ) {
    distanceKm = calculateDistanceKm(
      customerCoords.lat,
      customerCoords.lng,
      product.latitude,
      product.longitude
    );
  }

  const sellerPin = (product.pinCode || '').replace(/\D/g, '');
  const sellerDistrict = (product.district || '').trim().toLowerCase();
  const sellerState = (product.state || '').trim().toLowerCase();
  const normCustDistrict = customerDistrict.trim().toLowerCase();
  const normCustState = customerState.trim().toLowerCase();

  if (distanceKm !== null) {
    if (distanceKm <= 35) return { zone: 'local', distanceKm };
    if (distanceKm <= 160) return { zone: 'nearby_district', distanceKm };
    if (distanceKm <= 550) return { zone: 'other_district', distanceKm };
    return { zone: 'long_distance', distanceKm };
  }

  // Fallback using district, state, and Indian PIN code sorting prefixes
  if (
    (sellerPin.length === 6 && cleanPin.length === 6 && sellerPin.slice(0, 3) === cleanPin.slice(0, 3)) ||
    (sellerDistrict && normCustDistrict && sellerDistrict === normCustDistrict)
  ) {
    return { zone: 'local', distanceKm: null };
  }

  if (
    sellerPin.length === 6 &&
    cleanPin.length === 6 &&
    sellerPin.slice(0, 2) === cleanPin.slice(0, 2)
  ) {
    return { zone: 'nearby_district', distanceKm: null };
  }

  if (
    (sellerState && normCustState && sellerState === normCustState) ||
    (sellerPin.length === 6 && cleanPin.length === 6 && sellerPin[0] === cleanPin[0])
  ) {
    return { zone: 'other_district', distanceKm: null };
  }

  return { zone: 'long_distance', distanceKm: null };
}

function formatEstimatedDate(daysAhead: number): string {
  const target = new Date();
  target.setDate(target.getDate() + Math.max(1, Math.round(daysAhead)));
  return target.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Calculates a single order-level delivery charge (never charging twice across items),
 * total weight surcharge, zone ETA, serviceability check, and optional GST/tax.
 */
export function calculateOrderDelivery(
  input: DeliveryCalculationInput
): DeliveryCalculationResult {
  const rates = getEffectiveDeliveryRates(input.settings);
  const cleanPin = (input.pinCode || '').replace(/\D/g, '').slice(0, 6);
  const pinValid = cleanPin.length === 6 && isValidPinCode(cleanPin);
  const subtotal = input.items.reduce(
    (sum, line) => sum + line.product.pricePerUnit * line.quantity,
    0
  );
  const totalWeightKg = Math.round(
    input.items.reduce(
      (sum, line) => sum + estimateItemWeightKg(line.product.unit, line.quantity),
      0
    ) * 100
  ) / 100;

  // Check serviceability if a valid 6-digit PIN is provided
  let deliverable = true;
  let unavailableReason = '';

  if (pinValid) {
    if (rates.unavailablePrefixes.some((prefix) => cleanPin.startsWith(prefix))) {
      deliverable = false;
      unavailableReason = `Delivery is currently unavailable for PIN code ${cleanPin}.`;
    } else {
      for (const line of input.items) {
        if (line.product.deliveryAvailable === false) {
          deliverable = false;
          unavailableReason = `${line.product.title} is available for farm pickup only.`;
          break;
        }
        const allowedPins = line.product.serviceablePinCodes || [];
        if (
          allowedPins.length > 0 &&
          !allowedPins.includes(cleanPin) &&
          line.product.pinCode !== cleanPin
        ) {
          deliverable = false;
          unavailableReason = `${line.product.title} is not serviceable to PIN code ${cleanPin}.`;
          break;
        }
      }
    }
  }

  // Pick the highest delivery zone across items so delivery is charged ONCE per order
  let zone: DeliveryZone = 'nearby_district';
  let maxDistance: number | null = null;

  if (input.items.length > 0) {
    let highestRank = 0;
    for (const line of input.items) {
      const classified = classifyZoneForProduct(
        line.product,
        cleanPin,
        input.customerState || '',
        input.customerDistrict || '',
        input.customerCoords
      );
      if (classified.distanceKm !== null) {
        maxDistance =
          maxDistance === null ? classified.distanceKm : Math.max(maxDistance, classified.distanceKm);
      }
      if (ZONE_RANK[classified.zone] > highestRank) {
        highestRank = ZONE_RANK[classified.zone];
        zone = classified.zone;
      }
    }
  }

  const zoneBaseMap: Record<DeliveryZone, number> = {
    local: rates.localFee,
    nearby_district: rates.nearbyDistrictFee,
    other_district: rates.otherDistrictFee,
    long_distance: rates.longDistanceFee,
  };
  const zoneEtaMap: Record<DeliveryZone, number> = {
    local: rates.localEtaDays,
    nearby_district: rates.nearbyEtaDays,
    other_district: rates.otherEtaDays,
    long_distance: rates.longDistanceEtaDays,
  };

  const baseFee = input.items.length === 0 ? 0 : zoneBaseMap[zone];
  const extraKg = Math.max(0, Math.ceil(totalWeightKg - 5));
  const weightSurcharge =
    input.items.length === 0 ? 0 : Math.round(extraKg * rates.weightChargePerKg);

  const freeDeliveryApplied =
    subtotal > 0 &&
    rates.freeDeliveryThreshold > 0 &&
    subtotal >= rates.freeDeliveryThreshold;
  const deliveryFee =
    subtotal === 0 || freeDeliveryApplied ? 0 : baseFee + weightSurcharge;
  const amountToFreeDelivery =
    rates.freeDeliveryThreshold > 0
      ? Math.max(0, Math.round(rates.freeDeliveryThreshold - subtotal))
      : 0;
  const estimatedDays = zoneEtaMap[zone];
  const taxAmount =
    rates.taxPercent > 0
      ? Math.round(subtotal * (rates.taxPercent / 100) * 100) / 100
      : 0;

  return {
    pinValid,
    deliverable,
    unavailableReason,
    zone,
    zoneLabel: DELIVERY_ZONE_LABELS[zone],
    baseFee,
    weightSurcharge,
    totalWeightKg,
    deliveryFee,
    freeDeliveryApplied,
    freeDeliveryThreshold: rates.freeDeliveryThreshold,
    amountToFreeDelivery,
    estimatedDeliveryDate: formatEstimatedDate(estimatedDays),
    estimatedDays,
    distanceKm: maxDistance,
    taxPercent: rates.taxPercent,
    taxAmount,
  };
}
