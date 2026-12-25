import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type { Coupon, MarketPriceRecord, PlatformSettings, Product } from '../types';
import { placeAtomicOrder } from '../services/firestoreService';
import { calculateOrderDelivery } from '../utils/deliveryPricing';
import {
  computePriceComparison,
  formatMarketDate,
  resolveMarketPriceForItem,
} from '../utils/marketPricing';
import { SmartImage } from './SmartImage';

export interface LocalCartLine {
  product: Product;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: LocalCartLine[];
  onUpdateQty: (productId: string, qty: number) => void;
  onRemove: (productId: string) => void;
  onSaveForLater?: (product: Product) => void;
  onClear: () => void;
  coupons: Coupon[];
  settings: PlatformSettings;
  marketPrices?: MarketPriceRecord[];
  customerCoords?: { lat: number; lng: number } | null;
  currentUserId?: string;
  currentUserName?: string;
  defaultCity?: string;
  defaultState?: string;
  defaultDistrict?: string;
  defaultPinCode?: string;
  defaultAddress?: string;
  onRequireSignIn: () => void;
  onOrdersPlaced: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemove,
  onSaveForLater,
  onClear,
  coupons,
  settings,
  marketPrices = [],
  customerCoords = null,
  currentUserId,
  currentUserName,
  defaultCity,
  defaultState,
  defaultDistrict,
  defaultPinCode,
  defaultAddress,
  onRequireSignIn,
  onOrdersPlaced,
}) => {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMessage, setCouponMessage] = useState('');
  const [shippingCity, setShippingCity] = useState(defaultCity || 'Chennai');
  const [shippingState, setShippingState] = useState(defaultState || 'Tamil Nadu');
  const [shippingDistrict, setShippingDistrict] = useState(defaultDistrict || '');
  const [shippingPinCode, setShippingPinCode] = useState(defaultPinCode || '');
  const [shippingAddress, setShippingAddress] = useState(defaultAddress || '');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'cod'>('upi');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrders, setConfirmedOrders] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    if (!shippingCity && defaultCity) setShippingCity(defaultCity);
    if (!shippingState && defaultState) setShippingState(defaultState);
    if (!shippingDistrict && defaultDistrict) setShippingDistrict(defaultDistrict);
    if (!shippingPinCode && defaultPinCode) setShippingPinCode(defaultPinCode);
    if (!shippingAddress && defaultAddress) setShippingAddress(defaultAddress);
  }, [open, defaultCity, defaultState, defaultDistrict, defaultPinCode, defaultAddress]);

  const lineBreakdowns = useMemo(
    () =>
      items.map((line) => {
        const resolved = resolveMarketPriceForItem({
          title: line.product.title,
          subcategory: line.product.subcategory,
          categorySlug: line.product.categorySlug,
          unit: line.product.unit,
          marketPrices,
          embeddedPrice: line.product.marketPrice,
          embeddedSource: line.product.marketPriceSource,
          embeddedUpdatedAt: line.product.marketPriceUpdatedAt,
        });
        const compare = computePriceComparison(line.product.pricePerUnit, resolved);
        return {
          line,
          compare,
          lineSubtotal: Math.round(line.product.pricePerUnit * line.quantity * 100) / 100,
          lineMarketSavings:
            compare && compare.status === 'saving'
              ? Math.round(compare.diff * line.quantity * 100) / 100
              : 0,
        };
      }),
    [items, marketPrices]
  );

  const subtotal = useMemo(
    () => Math.round(lineBreakdowns.reduce((sum, b) => sum + b.lineSubtotal, 0) * 100) / 100,
    [lineBreakdowns]
  );

  const totalMarketSavings = useMemo(
    () => Math.round(lineBreakdowns.reduce((sum, b) => sum + b.lineMarketSavings, 0) * 100) / 100,
    [lineBreakdowns]
  );

  const deliveryCalc = useMemo(
    () =>
      calculateOrderDelivery({
        items,
        pinCode: shippingPinCode,
        customerState: shippingState,
        customerDistrict: shippingDistrict || shippingCity,
        customerCoords,
        settings,
      }),
    [items, shippingPinCode, shippingState, shippingDistrict, shippingCity, customerCoords, settings]
  );

  const discountAmount =
    appliedCoupon && subtotal >= appliedCoupon.minOrder
      ? Math.round(subtotal * (appliedCoupon.discountPercent / 100))
      : 0;

  const grandTotal = Math.max(
    0,
    Math.round((subtotal + deliveryCalc.deliveryFee + deliveryCalc.taxAmount - discountAmount) * 100) / 100
  );

  if (!open) return null;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const match = coupons.find((c) => c.code === code && c.active);
    if (!match) {
      setAppliedCoupon(null);
      setCouponMessage('Coupon code not found or inactive.');
      return;
    }
    if (subtotal < match.minOrder) {
      setAppliedCoupon(null);
      setCouponMessage(
        `Minimum order of ₹${match.minOrder.toLocaleString('en-IN')} required for ${match.code}.`
      );
      return;
    }
    setAppliedCoupon(match);
    setCouponMessage(`${match.code} applied (${match.discountPercent}% off).`);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    if (items.length === 0) return;

    const cleanPin = shippingPinCode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setError('Please enter a valid 6-digit Indian delivery PIN code to calculate delivery charges.');
      return;
    }
    if (!deliveryCalc.deliverable) {
      setError(deliveryCalc.unavailableReason || 'Delivery is unavailable for this PIN code.');
      return;
    }
    if (shippingCity.trim().length < 2 || shippingAddress.trim().length < 6) {
      setError('Please enter a valid delivery city and full street address.');
      return;
    }

    setProcessing(true);
    try {
      let paymentOrderId = 'cod';
      let paymentRef = 'cash_on_delivery';
      let paymentStatus: 'pending' | 'paid' = 'pending';

      if (paymentMethod !== 'cod') {
        const orderRes = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountInr: grandTotal,
            receipt: `uh_${Date.now()}`,
          }),
        });
        if (!orderRes.ok) {
          const payload = (await orderRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error || 'Could not initiate payment.');
        }
        const orderData = (await orderRes.json()) as {
          orderId: string;
          paymentId?: string;
          amountPaise: number;
          mode: string;
          signatureToken?: string;
        };

        if (orderData.mode === 'sandbox_verified' && orderData.paymentId && orderData.signatureToken) {
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: orderData.orderId,
              paymentId: orderData.paymentId,
              amountPaise: orderData.amountPaise,
              signature: orderData.signatureToken,
            }),
          });
          const verifyData = (await verifyRes.json()) as {
            verified?: boolean;
            paymentRef?: string;
            error?: string;
          };
          if (!verifyRes.ok || !verifyData.verified) {
            throw new Error(verifyData.error || 'Payment signature verification failed.');
          }
          paymentOrderId = orderData.orderId;
          paymentRef = verifyData.paymentRef || orderData.paymentId;
          paymentStatus = 'paid';
        } else {
          paymentOrderId = orderData.orderId;
          paymentRef = `pending_${orderData.orderId}`;
        }
      }

      const placedNums: string[] = [];
      for (let i = 0; i < lineBreakdowns.length; i++) {
        const { line, compare, lineSubtotal } = lineBreakdowns[i];
        const lineShare = subtotal > 0 ? lineSubtotal / subtotal : 0;
        const lineDiscount = Math.round(discountAmount * lineShare);
        const lineTax = Math.round(deliveryCalc.taxAmount * lineShare * 100) / 100;
        // Charge delivery ONCE per order on the first line item (never charge twice!)
        const lineDelivery = i === 0 ? deliveryCalc.deliveryFee : 0;

        const order = await placeAtomicOrder({
          customerId: currentUserId,
          customerName: currentUserName || 'Customer',
          productId: line.product.id,
          quantity: line.quantity,
          deliveryFee: lineDelivery,
          discountAmount: lineDiscount,
          couponCode: appliedCoupon?.code || '',
          commissionPercent: settings.commissionPercent,
          paymentMethod,
          paymentStatus,
          paymentOrderId,
          paymentRef,
          shippingCity,
          shippingAddress: `${shippingAddress.trim()} (${shippingDistrict || shippingCity}, ${shippingState} - ${cleanPin})`.slice(0, 300),
          taxAmount: lineTax,
          deliveryZone: deliveryCalc.zoneLabel,
          deliveryPinCode: cleanPin,
          marketPriceRef: compare?.marketPrice,
          totalWeightKg: i === 0 ? deliveryCalc.totalWeightKg : 0,
          estimatedDeliveryDate: deliveryCalc.estimatedDeliveryDate,
        });
        placedNums.push(order.orderNumber);
      }

      setConfirmedOrders(placedNums);
      onClear();
      setAppliedCoupon(null);
      setCouponInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout could not be completed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="w-full max-w-lg bg-white h-full border-l border-[#E3E6DF] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E3E6DF] flex items-center justify-between bg-[#153B22] text-white">
          <div>
            <h2 className="font-display text-lg font-semibold">Cart &amp; Checkout</h2>
            <p className="text-[11px] text-[#C8DFCE]">
              {items.reduce((sum, l) => sum + l.quantity, 0)} items · Est. weight {deliveryCalc.totalWeightKg} kg
            </p>
          </div>
          <button
            onClick={() => {
              setConfirmedOrders([]);
              onClose();
            }}
            aria-label="Close bag"
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {confirmedOrders.length > 0 ? (
            <div className="bg-[#EAF2EC] border border-[#C6DBC9] rounded-xl p-6 space-y-4 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#1E5631] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-xl font-semibold text-[#18221B]">Order confirmed</h3>
                <p className="text-sm text-[#56635A]">
                  Stock has been reserved and farmers have been notified. Estimated delivery by{' '}
                  <strong>{deliveryCalc.estimatedDeliveryDate}</strong>.
                </p>
              </div>
              <div className="font-mono text-xs text-[#1E5631] space-y-1">
                {confirmedOrders.map((num) => (
                  <div key={num}>{num}</div>
                ))}
              </div>
              <button
                onClick={() => {
                  setConfirmedOrders([]);
                  onClose();
                  onOrdersPlaced();
                }}
                className="w-full py-2.5 px-4 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
              >
                Track live orders
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="font-medium text-[#18221B]">Your cart is empty</p>
              <p className="text-sm text-[#56635A]">
                Add direct-from-farm vegetables, grains, or spices to see market price savings and delivery rates.
              </p>
            </div>
          ) : (
            <>
              {/* 1. Product Order Summary */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#18221B]">1. Order Summary</h3>
                  {totalMarketSavings > 0 && (
                    <span className="text-[11px] font-semibold text-[#1E5631] tabular-nums">
                      Saving ₹{totalMarketSavings.toLocaleString('en-IN')} vs market
                    </span>
                  )}
                </div>

                <div className="divide-y divide-[#E3E6DF] border border-[#E3E6DF] rounded-xl px-3 bg-white">
                  {lineBreakdowns.map(({ line, compare, lineSubtotal }) => (
                    <div key={line.product.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                        <SmartImage
                          src={line.product.imageUrl || line.product.images?.[0] || ''}
                          alt={line.product.title}
                          fallbackLabel={line.product.title}
                          productTitle={line.product.title}
                          category={line.product.categorySlug}
                          subcategory={line.product.subcategory}
                          strictOriginalOnly
                          fit="cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-[#18221B] truncate">
                          {line.product.title}
                        </p>
                        <p className="text-[11px] text-[#56635A] truncate">
                          Seller: {line.product.farmName} · ₹{line.product.pricePerUnit}/{line.product.unit}
                        </p>
                        {compare && (
                          <p className="text-[10px] text-[#6B776F] tabular-nums">
                            Market Ref: ₹{compare.marketPrice.toLocaleString('en-IN')}/{line.product.unit}
                            {compare.status === 'saving' && (
                              <span className="text-[#1E5631] font-semibold">
                                {' '}· Save ₹{compare.diff}/{line.product.unit}
                              </span>
                            )}
                            {compare.updatedDate ? ` · ${formatMarketDate(compare.updatedDate)}` : ''}
                          </p>
                        )}
                        <div className="pt-1.5 flex flex-wrap items-center gap-3">
                          <div className="inline-flex items-center border border-[#E3E6DF] rounded-md">
                            <button
                              onClick={() => onUpdateQty(line.product.id, line.quantity - 1)}
                              className="p-1 text-[#18221B] hover:bg-[#F1F3EE] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono text-xs tabular-nums">
                              {line.quantity}
                            </span>
                            <button
                              onClick={() =>
                                onUpdateQty(
                                  line.product.id,
                                  Math.min(line.product.stockQty, line.quantity + 1)
                                )
                              }
                              className="p-1 text-[#18221B] hover:bg-[#F1F3EE] cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {onSaveForLater && (
                            <button
                              type="button"
                              onClick={() => onSaveForLater(line.product)}
                              className="text-[11px] font-medium text-[#1E5631] hover:underline cursor-pointer"
                            >
                              Save for later
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-2">
                        <p className="font-mono text-sm font-semibold text-[#18221B] tabular-nums">
                          ₹{lineSubtotal.toLocaleString('en-IN')}
                        </p>
                        <button
                          onClick={() => onRemove(line.product.id)}
                          className="text-[11px] text-[#56635A] hover:text-[#B42318] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Free delivery progress */}
              {deliveryCalc.freeDeliveryThreshold > 0 && (
                <div className="rounded-lg bg-[#EAF2EC] border border-[#C6DBC9] px-3.5 py-2.5 text-xs text-[#153B22] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#1E5631] shrink-0" />
                  {deliveryCalc.freeDeliveryApplied ? (
                    <span className="font-medium">
                      Your order qualifies for <strong>FREE delivery</strong> (above ₹{deliveryCalc.freeDeliveryThreshold.toLocaleString('en-IN')}).
                    </span>
                  ) : (
                    <span>
                      Add <strong>₹{deliveryCalc.amountToFreeDelivery.toLocaleString('en-IN')}</strong> more to unlock free delivery.
                    </span>
                  )}
                </div>
              )}

              {/* Coupon */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#18221B]">Discount Coupon</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Try HARVEST10"
                    className="flex-1 px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 text-sm font-medium border border-[#E3E6DF] rounded-lg hover:bg-[#F1F3EE] cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponMessage && <p className="text-xs text-[#56635A]">{couponMessage}</p>}
              </div>

              {/* 2. Delivery Address & Automatic Rate Calculation */}
              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-3.5 pt-2 border-t border-[#E3E6DF]">
                <h3 className="text-xs font-semibold text-[#18221B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#1E5631]" />
                  2. Customer Delivery Address
                </h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs text-[#18221B]">
                    <span>Delivery PIN Code *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={shippingPinCode}
                      onChange={(e) => setShippingPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="600001"
                      className="w-full px-3 py-2 text-sm font-mono border border-[#E3E6DF] rounded-lg"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#18221B]">
                    <span>City / Town *</span>
                    <input
                      type="text"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      placeholder="Chennai, Madurai..."
                      className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs text-[#18221B]">
                    <span>District</span>
                    <input
                      type="text"
                      value={shippingDistrict}
                      onChange={(e) => setShippingDistrict(e.target.value)}
                      placeholder="District name"
                      className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#18221B]">
                    <span>State</span>
                    <input
                      type="text"
                      value={shippingState}
                      onChange={(e) => setShippingState(e.target.value)}
                      placeholder="Tamil Nadu"
                      className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs text-[#18221B]">
                  <span>Full Street Address *</span>
                  <textarea
                    required
                    rows={2}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Door no, street, landmark, area"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg resize-none"
                  />
                </label>

                {/* Live Delivery Zone Feedback */}
                {deliveryCalc.pinValid && !deliveryCalc.deliverable ? (
                  <div className="flex items-start gap-2 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] px-3 py-2.5 text-xs text-[#B42318]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{deliveryCalc.unavailableReason}</span>
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#F8F8F5] border border-[#E3E6DF] px-3 py-2 text-xs text-[#56635A] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-[#18221B]">{deliveryCalc.zoneLabel}</strong>
                      {deliveryCalc.distanceKm !== null ? ` (${deliveryCalc.distanceKm} km)` : ''} ·{' '}
                      {deliveryCalc.totalWeightKg} kg
                    </span>
                    <span className="font-medium text-[#1E5631]">
                      Est. {deliveryCalc.estimatedDeliveryDate}
                    </span>
                  </div>
                )}

                {/* 3. Payment Method */}
                <div className="space-y-2 pt-2">
                  <label className="text-xs font-semibold text-[#18221B] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1E5631]" />
                    3. Payment Method (Razorpay Verified)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'upi', label: 'UPI / GPay' },
                      { id: 'card', label: 'Debit / Credit Card' },
                      { id: 'netbanking', label: 'Net Banking' },
                      { id: 'cod', label: 'Cash on Delivery' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id as typeof paymentMethod)}
                        className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          paymentMethod === opt.id
                            ? 'border-[#1E5631] bg-[#EAF2EC] text-[#1E5631]'
                            : 'border-[#E3E6DF] text-[#56635A] hover:border-[#C5CBC0]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#56635A]">
                    {paymentMethod === 'cod'
                      ? 'Pay on doorstep delivery. Stock is reserved immediately.'
                      : 'Secured via server-side Razorpay / HMAC-SHA256 verification (sandbox mode when gateway keys are not attached).'}
                  </p>
                </div>

                {error && (
                  <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Sticky Price Breakdown Footer */}
        {items.length > 0 && confirmedOrders.length === 0 && (
          <div className="border-t border-[#E3E6DF] px-5 py-4 space-y-3 bg-[#F8F8F5]">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[#56635A]">
                <span>Subtotal ({items.reduce((s, l) => s + l.quantity, 0)} items)</span>
                <span className="font-mono tabular-nums text-[#18221B]">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-[#56635A]">
                <span>
                  Delivery ({deliveryCalc.zoneLabel}
                  {deliveryCalc.weightSurcharge > 0 && !deliveryCalc.freeDeliveryApplied
                    ? ` + ₹${deliveryCalc.weightSurcharge} weight`
                    : ''}
                  )
                </span>
                <span className="font-mono tabular-nums text-[#18221B]">
                  {deliveryCalc.freeDeliveryApplied ? 'FREE' : `₹${deliveryCalc.deliveryFee.toLocaleString('en-IN')}`}
                </span>
              </div>
              {deliveryCalc.taxPercent > 0 && (
                <div className="flex justify-between text-[#56635A]">
                  <span>Applicable Tax (GST {deliveryCalc.taxPercent}%)</span>
                  <span className="font-mono tabular-nums text-[#18221B]">
                    ₹{deliveryCalc.taxAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#1E5631]">
                  <span>Coupon Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">−₹{discountAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
              {totalMarketSavings > 0 && (
                <div className="flex justify-between text-[#1E5631] font-medium">
                  <span>Reference Market Savings</span>
                  <span className="font-mono tabular-nums">₹{totalMarketSavings.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#18221B] pt-2 border-t border-[#E3E6DF]">
                <span>Final Payable Amount</span>
                <span className="font-mono tabular-nums">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={processing || (deliveryCalc.pinValid && !deliveryCalc.deliverable)}
              className="w-full py-2.5 px-5 bg-[#1E5631] text-white text-sm font-semibold rounded-lg hover:bg-[#164225] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {processing
                ? 'Verifying & placing order...'
                : deliveryCalc.pinValid && !deliveryCalc.deliverable
                ? 'Delivery Unavailable for PIN'
                : currentUserId
                ? `Place Order · ₹${grandTotal.toLocaleString('en-IN')}`
                : 'Sign in to Place Order'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
