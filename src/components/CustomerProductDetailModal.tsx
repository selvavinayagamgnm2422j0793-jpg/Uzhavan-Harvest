import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { MapPin, Phone, User as UserIcon, X } from 'lucide-react';
import type { CustomerProduct, MarketPriceRecord } from '../types';
import {
  computePriceComparison,
  formatMarketDate,
  resolveMarketPriceForItem,
} from '../utils/marketPricing';
import { db } from '../firebase';
import { SmartImage } from './SmartImage';
import { ProductImageGallery } from './ProductImageGallery';

interface CustomerProductDetailModalProps {
  item: CustomerProduct | null;
  marketPrices?: MarketPriceRecord[];
  relatedItems?: CustomerProduct[];
  onSelectItem?: (cp: CustomerProduct) => void;
  onClose: () => void;
}

export const CustomerProductDetailModal: React.FC<CustomerProductDetailModalProps> = ({
  item,
  marketPrices = [],
  relatedItems = [],
  onSelectItem,
  onClose,
}) => {
  const [freshItem, setFreshItem] = useState<CustomerProduct | null>(null);

  useEffect(() => {
    if (!item) {
      setFreshItem(null);
      return;
    }
    let cancelled = false;
    setFreshItem(null);
    getDoc(doc(db, 'customerProducts', item.productId))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() as Partial<CustomerProduct>;
        const imageList = Array.isArray(data.images)
          ? data.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
          : item.images;
        setFreshItem({
          ...item,
          ...data,
          productId: snap.id,
          images: imageList || [],
        });
      })
      .catch(() => {
        // Keep passed item prop if offline/unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [item?.productId]);

  if (!item) return null;

  const activeItem = freshItem && freshItem.productId === item.productId ? freshItem : item;
  const priceCompare = computePriceComparison(
    activeItem.expectedPrice,
    resolveMarketPriceForItem({
      title: activeItem.productName,
      categorySlug: activeItem.category.toLowerCase().replace(/\s+/g, '-'),
      unit: activeItem.unit,
      marketPrices,
    })
  );
  const related = relatedItems
    .filter((cp) => cp.productId !== activeItem.productId && cp.category === activeItem.category && cp.quantity > 0)
    .slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.productName}
    >
      <div
        className="bg-white rounded-2xl border border-[#E3E6DF] max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white flex items-center justify-between px-6 py-4 border-b border-[#E3E6DF]">
          <div>
            <p className="text-[11px] font-medium text-[#1E5631]">{activeItem.category} · Member Listing</p>
            <h3 className="font-display text-xl font-semibold text-[#18221B]">
              {activeItem.productName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing details"
            className="p-1.5 rounded-lg hover:bg-[#F8F8F5] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#56635A]" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
          <ProductImageGallery
            productId={activeItem.productId}
            productName={activeItem.productName}
            primaryImage={activeItem.images?.[0] || ''}
            images={activeItem.images || []}
            category={activeItem.category}
          />

          <div className="flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl p-3.5 space-y-0.5">
                  <p className="text-[#56635A]">Expected Price</p>
                  <p className="font-mono text-xl font-bold text-[#1E5631] tabular-nums">
                    ₹{activeItem.expectedPrice.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-[#56635A]">per {activeItem.unit}</p>
                </div>
                <div className="bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl p-3.5 space-y-0.5">
                  <p className="text-[#56635A]">Available Stock</p>
                  <p className="font-mono text-xl font-bold text-[#18221B] tabular-nums">
                    {activeItem.quantity}
                  </p>
                  <p className="text-[11px] text-[#1E5631] font-medium">{activeItem.unit} available</p>
                </div>
              </div>

              {priceCompare && (
                <div className="rounded-lg bg-[#F8F8F5] border border-[#E3E6DF] px-3 py-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#56635A]">
                      Market Price:{' '}
                      <span className={`font-mono text-[#18221B] ${priceCompare.status === 'saving' ? 'line-through' : ''}`}>
                        ₹{priceCompare.marketPrice.toLocaleString('en-IN')}/{activeItem.unit}
                      </span>
                    </span>
                    {priceCompare.status === 'saving' ? (
                      <span className="font-semibold text-[#1E5631]">
                        Save ₹{priceCompare.diff.toLocaleString('en-IN')}/{activeItem.unit}
                      </span>
                    ) : priceCompare.status === 'above' ? (
                      <span className="font-semibold text-[#B4690E]">
                        +₹{Math.abs(priceCompare.diff).toLocaleString('en-IN')} vs market
                      </span>
                    ) : (
                      <span className="text-[#56635A]">At market</span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#6B776F]">
                    {priceCompare.source}
                    {priceCompare.updatedDate ? ` · ${formatMarketDate(priceCompare.updatedDate)}` : ''}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#18221B]">Description</p>
                <p className="text-sm text-[#56635A] whitespace-pre-line leading-relaxed">
                  {activeItem.description}
                </p>
              </div>

              <div className="bg-[#EAF2EC]/65 border border-[#C6DBC9] rounded-xl p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-[#18221B] inline-flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-[#1E5631]" /> Seller: {activeItem.customerName}
                </p>
                <p className="text-[#56635A] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#1E5631] shrink-0" />
                  <span>{activeItem.location || [activeItem.village, activeItem.district, activeItem.state].filter(Boolean).join(', ')}</span>
                </p>
              </div>
            </div>

            <a
              href={`tel:+91${activeItem.contactNumber}`}
              className="w-full py-3 px-4 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" /> Contact Seller (+91 {activeItem.contactNumber})
            </a>
          </div>
        </div>

        {related.length > 0 && (
          <div className="border-t border-[#E3E6DF] bg-[#F8F8F5] px-6 py-5 space-y-3">
            <h4 className="font-display text-base font-semibold text-[#18221B]">
              More in {activeItem.category}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {related.map((rel) => (
                <button
                  key={rel.productId}
                  type="button"
                  onClick={() => onSelectItem?.(rel)}
                  className="text-left bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl overflow-hidden cursor-pointer"
                >
                  <div className="aspect-[4/3] bg-[#F4F6F2] overflow-hidden">
                    <SmartImage
                      src={rel.images?.[0] || ''}
                      alt={rel.productName}
                      fallbackLabel={rel.productName}
                      productTitle={rel.productName}
                      category={rel.category}
                      fit="cover"
                    />
                  </div>
                  <div className="p-2 space-y-0.5">
                    <p className="text-xs font-semibold text-[#18221B] line-clamp-1">{rel.productName}</p>
                    <p className="font-mono text-xs font-bold text-[#1E5631]">
                      ₹{rel.expectedPrice.toLocaleString('en-IN')}/{rel.unit}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
