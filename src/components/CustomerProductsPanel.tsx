import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ImagePlus,
  Link2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  CUSTOMER_PRODUCT_UNITS,
  MAX_CUSTOMER_PRODUCT_IMAGES,
  createCustomerProduct,
  deleteCustomerProduct,
  generateCustomerProductId,
  isValidHttpsImageUrl,
  updateCustomerProduct,
  uploadCustomerProductImages,
  validateImageFile,
} from '../services/customerProductService';
import type { MergedIndiaLocations } from '../data/indiaLocations';
import type { Category, CustomerProduct, CustomerProductUnit, UserProfile } from '../types';
import { IndiaLocationPicker, type LocationValue } from './IndiaLocationPicker';
import { SmartImage } from './SmartImage';

interface CustomerProductsPanelProps {
  mode: 'add-product' | 'my-products';
  currentUserId: string;
  userProfile: UserProfile;
  categories: Category[];
  products: CustomerProduct[];
  indiaLocations: MergedIndiaLocations;
  onNavigateMode: (next: 'add-product' | 'my-products') => void;
}

const FALLBACK_CATEGORIES = [
  'Fresh Vegetables',
  'Fresh Fruits',
  'Grains & Cereals',
  'Pulses & Legumes',
  'Spices & Masala',
  'Dairy & Honey',
  'Organic Products',
  'Seeds & Saplings',
];

const emptyLocation = (profile?: UserProfile): LocationValue => ({
  country: 'India',
  stateId: '',
  state: profile?.state || '',
  stateCode: profile?.stateCode || '',
  districtId: '',
  district: profile?.district || '',
  districtCode: profile?.districtCode || '',
  taluk: profile?.taluk || '',
  village: profile?.village || '',
  pinCode: profile?.pinCode || '',
});

const statusBadge = (status: CustomerProduct['approvalStatus']) => {
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EAF2EC] text-[#1E5631] border border-[#C6DBC9]">
        <CheckCircle2 className="w-3 h-3" /> Approved
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FEF2F2] text-[#B42318] border border-[#F5C6C6]">
        <XCircle className="w-3 h-3" /> Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FEF6E6] text-[#7D4B06] border border-[#F5D693]">
      <Clock className="w-3 h-3" /> Pending
    </span>
  );
};

export const CustomerProductsPanel: React.FC<CustomerProductsPanelProps> = ({
  mode,
  currentUserId,
  userProfile,
  categories,
  products,
  indiaLocations,
  onNavigateMode,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const emailVerified = Boolean(auth.currentUser?.emailVerified);

  const categoryOptions = useMemo(() => {
    const names = categories.map((c) => c.name);
    return Array.from(new Set([...names, ...FALLBACK_CATEGORIES]));
  }, [categories]);

  // Form state
  const [editingProduct, setEditingProduct] = useState<CustomerProduct | null>(null);
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState(categoryOptions[0] || 'Fresh Vegetables');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState<CustomerProductUnit>('kg');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [contactNumber, setContactNumber] = useState(userProfile.mobileNumber || '');
  const [locationValue, setLocationValue] = useState<LocationValue>(() =>
    emptyLocation(userProfile)
  );
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<{ file: File; preview: string }[]>([]);
  const [urlInput, setUrlInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // My products filter & delete confirm
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Resolve initial stateId / districtId from user profile when locations load
  const resolveLocationIds = (
    stateName: string,
    districtName: string,
    talukName?: string,
    villageName?: string,
    pin?: string
  ): LocationValue => {
    const matchedState = indiaLocations.states.find(
      (s) => s.stateName.toLowerCase() === stateName.trim().toLowerCase()
    );
    const districts = matchedState
      ? indiaLocations.districtsByState.get(matchedState.stateId) || []
      : [];
    const matchedDistrict = districts.find(
      (d) => d.districtName.toLowerCase() === districtName.trim().toLowerCase()
    );
    return {
      country: 'India',
      stateId: matchedState?.stateId || '',
      state: matchedState?.stateName || stateName,
      stateCode: matchedState?.stateCode || '',
      districtId: matchedDistrict?.districtId || '',
      district: matchedDistrict?.districtName || districtName,
      districtCode: matchedDistrict?.districtCode || '',
      taluk: talukName || '',
      village: villageName || '',
      pinCode: pin || '',
    };
  };

  useEffect(() => {
    if (!editingProduct && !locationValue.stateId && userProfile.state) {
      setLocationValue(
        resolveLocationIds(
          userProfile.state,
          userProfile.district || '',
          userProfile.taluk,
          userProfile.village,
          userProfile.pinCode
        )
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indiaLocations.states.length]);

  useEffect(() => {
    return () => {
      pendingFiles.forEach((item) => URL.revokeObjectURL(item.preview));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    pendingFiles.forEach((item) => URL.revokeObjectURL(item.preview));
    setEditingProduct(null);
    setProductName('');
    setCategory(categoryOptions[0] || 'Fresh Vegetables');
    setDescription('');
    setQuantity('10');
    setUnit('kg');
    setExpectedPrice('');
    setContactNumber(userProfile.mobileNumber || '');
    setLocationValue(
      resolveLocationIds(
        userProfile.state || '',
        userProfile.district || '',
        userProfile.taluk,
        userProfile.village,
        userProfile.pinCode
      )
    );
    setExistingImages([]);
    setPendingFiles([]);
    setUrlInput('');
    setUploadProgress('');
    setErrorMsg('');
  };

  const handleStartEdit = (prod: CustomerProduct) => {
    pendingFiles.forEach((item) => URL.revokeObjectURL(item.preview));
    setEditingProduct(prod);
    setProductName(prod.productName);
    setCategory(prod.category);
    setDescription(prod.description);
    setQuantity(String(prod.quantity));
    setUnit(prod.unit);
    setExpectedPrice(String(prod.expectedPrice));
    setContactNumber(prod.contactNumber);
    setLocationValue(
      resolveLocationIds(prod.state, prod.district, prod.taluk, prod.village, prod.pinCode)
    );
    setExistingImages([...(prod.images || [])]);
    setPendingFiles([]);
    setUrlInput('');
    setErrorMsg('');
    setSuccessMsg('');
    onNavigateMode('add-product');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const totalCount = existingImages.length + pendingFiles.length + files.length;
    if (totalCount > MAX_CUSTOMER_PRODUCT_IMAGES) {
      setErrorMsg(`You can add up to ${MAX_CUSTOMER_PRODUCT_IMAGES} images per product.`);
      e.target.value = '';
      return;
    }
    const nextItems: { file: File; preview: string }[] = [];
    for (const file of files) {
      const err = validateImageFile(file);
      if (err) {
        setErrorMsg(err);
        e.target.value = '';
        return;
      }
      nextItems.push({ file, preview: URL.createObjectURL(file) });
    }
    setPendingFiles((prev) => [...prev, ...nextItems]);
    e.target.value = '';
  };

  const handleAddImageUrl = () => {
    setErrorMsg('');
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!isValidHttpsImageUrl(trimmed)) {
      setErrorMsg('Please enter a valid HTTPS image URL (starting with https://).');
      return;
    }
    if (existingImages.length + pendingFiles.length >= MAX_CUSTOMER_PRODUCT_IMAGES) {
      setErrorMsg(`Maximum of ${MAX_CUSTOMER_PRODUCT_IMAGES} images reached.`);
      return;
    }
    if (!existingImages.includes(trimmed)) {
      setExistingImages((prev) => [...prev, trimmed]);
    }
    setUrlInput('');
  };

  const handleRemoveExistingImage = (idx: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRemovePendingFile = (idx: number) => {
    setPendingFiles((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!emailVerified) {
      setErrorMsg('Please verify your email address before submitting a product.');
      return;
    }

    const qtyNum = Number(quantity);
    const priceNum = Number(expectedPrice);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg('Please enter a valid positive quantity.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setErrorMsg('Please enter a valid expected price greater than ₹0.');
      return;
    }
    if (!locationValue.state || !locationValue.district || !locationValue.village.trim()) {
      setErrorMsg('Please select your State, District, and enter your Village.');
      return;
    }

    setSubmitting(true);
    try {
      const targetProductId = editingProduct?.productId || generateCustomerProductId();
      let uploadedUrls: string[] = [];
      if (pendingFiles.length > 0) {
        setUploadProgress(`Uploading 0/${pendingFiles.length} images...`);
        uploadedUrls = await uploadCustomerProductImages(
          pendingFiles.map((item) => item.file),
          currentUserId,
          targetProductId,
          (done, total) => setUploadProgress(`Uploading ${done}/${total} images...`)
        );
      }

      const finalImages = [...existingImages, ...uploadedUrls].slice(0, MAX_CUSTOMER_PRODUCT_IMAGES);
      const payload = {
        productId: targetProductId,
        customerId: currentUserId,
        customerName: userProfile.displayName || userProfile.fullName || 'Customer',
        productName,
        category,
        description,
        images: finalImages,
        quantity: qtyNum,
        unit,
        expectedPrice: priceNum,
        state: locationValue.state,
        stateCode: locationValue.stateCode,
        district: locationValue.district,
        districtCode: locationValue.districtCode,
        taluk: locationValue.taluk,
        village: locationValue.village,
        pinCode: locationValue.pinCode,
        contactNumber,
      };

      if (editingProduct) {
        await updateCustomerProduct(editingProduct.productId, payload);
        setSuccessMsg(
          'Your product was updated and resubmitted for Admin approval. It will appear publicly once approved.'
        );
      } else {
        await createCustomerProduct(payload);
        setSuccessMsg(
          'Product submitted successfully! Its status is Pending Approval until an Admin reviews it.'
        );
      }
      resetForm();
      onNavigateMode('my-products');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit product.');
    } finally {
      setSubmitting(false);
      setUploadProgress('');
    }
  };

  const handleConfirmDelete = async (productId: string) => {
    setDeleting(true);
    setErrorMsg('');
    try {
      await deleteCustomerProduct(productId);
      setConfirmDeleteId(null);
      setSuccessMsg('Pending product deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeleting(false);
    }
  };

  const counts = useMemo(
    () => ({
      ALL: products.length,
      PENDING: products.filter((p) => p.approvalStatus === 'PENDING').length,
      APPROVED: products.filter((p) => p.approvalStatus === 'APPROVED').length,
      REJECTED: products.filter((p) => p.approvalStatus === 'REJECTED').length,
    }),
    [products]
  );

  const filteredProducts = useMemo(
    () =>
      statusFilter === 'ALL'
        ? products
        : products.filter((p) => p.approvalStatus === statusFilter),
    [products, statusFilter]
  );

  const formatDate = (ts: unknown) => {
    if (!ts) return 'Just now';
    const maybe = ts as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().toLocaleDateString('en-IN');
    if (typeof maybe.seconds === 'number') return new Date(maybe.seconds * 1000).toLocaleDateString('en-IN');
    if (typeof ts === 'string') {
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? ts : d.toLocaleDateString('en-IN');
    }
    return 'Recent';
  };

  if (mode === 'add-product') {
    const totalImages = existingImages.length + pendingFiles.length;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E6DF] pb-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
              {editingProduct ? 'Edit & Resubmit Product' : 'Add Products'}
            </h2>
            <p className="text-sm text-[#56635A]">
              List your agricultural produce on Uzhavan Harvest. Every submission is reviewed by an Admin before appearing publicly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onNavigateMode('my-products');
            }}
            className="px-4 py-2 text-xs font-medium border border-[#E3E6DF] bg-white text-[#18221B] rounded-lg hover:bg-[#EAF2EC] hover:text-[#1E5631] cursor-pointer"
          >
            View My Products ({products.length})
          </button>
        </div>

        {!emailVerified && (
          <div className="rounded-xl bg-[#FEF6E6] border border-[#F5D693] px-4 py-3 text-xs text-[#7D4B06] flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Please verify your email address before submitting products. Check your inbox for the verification link, or sign in with Google for instant verification.
            </p>
          </div>
        )}

        {editingProduct && (
          <div className="rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-3 text-xs text-[#1E5631] flex items-center justify-between gap-3">
            <span>
              Editing <strong>{editingProduct.productName}</strong>. Saving will resubmit it with <strong>Pending Approval</strong> status.
            </span>
            <button
              type="button"
              onClick={resetForm}
              className="underline font-medium cursor-pointer shrink-0"
            >
              Cancel edit
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E3E6DF] rounded-xl p-5 sm:p-8 space-y-6"
        >
          {/* Basic Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Product Name <span className="text-[#B42318]">*</span></span>
              <input
                required
                minLength={2}
                maxLength={120}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Country Tomato, Homemade Ghee, Fresh Honey"
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal focus:outline-none focus:border-[#1E5631]"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Product Category <span className="text-[#B42318]">*</span></span>
              <select
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white focus:outline-none focus:border-[#1E5631]"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Product Description <span className="text-[#B42318]">*</span></span>
            <textarea
              required
              rows={3}
              minLength={5}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe freshness, harvest method, variety, quality grade, and pickup/delivery notes..."
              className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none focus:outline-none focus:border-[#1E5631]"
            />
            <span className="block text-[11px] font-normal text-[#86928A] text-right">
              {description.length}/1500
            </span>
          </label>

          {/* Quantity, Unit, Expected Price, Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Product Quantity <span className="text-[#B42318]">*</span></span>
              <input
                required
                type="number"
                min="0.01"
                max="1000000"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 25"
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono focus:outline-none focus:border-[#1E5631]"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Unit <span className="text-[#B42318]">*</span></span>
              <select
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value as CustomerProductUnit)}
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white focus:outline-none focus:border-[#1E5631]"
              >
                {CUSTOMER_PRODUCT_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Expected Price (₹) <span className="text-[#B42318]">*</span></span>
              <input
                required
                type="number"
                min="1"
                max="10000000"
                step="any"
                value={expectedPrice}
                onChange={(e) => setExpectedPrice(e.target.value)}
                placeholder="e.g. 850"
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono focus:outline-none focus:border-[#1E5631]"
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Contact Number <span className="text-[#B42318]">*</span></span>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={14}
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono focus:outline-none focus:border-[#1E5631]"
              />
            </label>
          </div>

          {/* Product Images */}
          <div className="space-y-3 border-t border-[#E3E6DF] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#18221B] inline-flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-[#1E5631]" /> Product Images
                </h3>
                <p className="text-xs text-[#56635A]">
                  Upload up to {MAX_CUSTOMER_PRODUCT_IMAGES} clear photos (JPG, PNG, WebP · max 5 MB each) or add HTTPS image URLs.
                </p>
              </div>
              <span className="text-xs font-mono text-[#56635A]">
                {totalImages}/{MAX_CUSTOMER_PRODUCT_IMAGES}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={totalImages >= MAX_CUSTOMER_PRODUCT_IMAGES}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#EAF2EC] text-[#1E5631] border border-[#C6DBC9] rounded-lg hover:bg-[#DCEAE0] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload className="w-4 h-4" /> Upload from device
              </button>

              <div className="flex-1 flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Or paste an https:// image URL..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-[#E3E6DF] rounded-lg focus:outline-none focus:border-[#1E5631]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  disabled={totalImages >= MAX_CUSTOMER_PRODUCT_IMAGES || !urlInput.trim()}
                  className="px-3 py-2 text-xs font-medium border border-[#E3E6DF] bg-white text-[#18221B] rounded-lg hover:border-[#1E5631] cursor-pointer disabled:opacity-50"
                >
                  Add URL
                </button>
              </div>
            </div>

            {totalImages > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-1">
                {existingImages.map((src, idx) => (
                  <div
                    key={`existing-${idx}`}
                    className="relative aspect-square rounded-lg overflow-hidden border border-[#E3E6DF] bg-[#F8F8F5] group"
                  >
                    <SmartImage src={src} alt={`Product ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveExistingImage(idx)}
                      aria-label="Remove image"
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-[#B42318] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {pendingFiles.map((item, idx) => (
                  <div
                    key={`pending-${idx}`}
                    className="relative aspect-square rounded-lg overflow-hidden border border-[#1E5631]/40 bg-[#F8F8F5]"
                  >
                    <img
                      src={item.preview}
                      alt={`Upload preview ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#1E5631]/90 text-white text-[9px] font-medium">
                      Ready
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePendingFile(idx)}
                      aria-label="Remove upload"
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-[#B42318] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Product Location (State, District, Village) */}
          <div className="space-y-3 border-t border-[#E3E6DF] pt-5">
            <h3 className="text-sm font-semibold text-[#18221B] inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#1E5631]" /> Product Location
            </h3>
            <IndiaLocationPicker
              locations={indiaLocations}
              value={locationValue}
              onChange={setLocationValue}
              showAddress={false}
              showCoordinates={false}
              showServiceablePins={false}
              required
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-[#FEF2F2] border border-[#F5C6C6] px-4 py-2.5 text-xs text-[#B42318] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {uploadProgress && (
            <p className="text-xs text-[#1E5631] font-medium">{uploadProgress}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E3E6DF]">
            <p className="text-xs text-[#56635A]">
              Status upon submission: <strong className="text-[#7D4B06]">Pending Approval</strong>
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetForm}
                disabled={submitting}
                className="px-4 py-2.5 text-xs font-medium border border-[#E3E6DF] bg-white text-[#18221B] rounded-lg hover:bg-[#F8F8F5] cursor-pointer disabled:opacity-50"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={submitting || !emailVerified}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? 'Submitting...'
                  : editingProduct
                  ? 'Save & Resubmit Product'
                  : 'Submit Product'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // My Products View
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E6DF] pb-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
            My Products
          </h2>
          <p className="text-sm text-[#56635A]">
            Track Admin approval status for your submitted agricultural listings. Edit or delete pending items anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            onNavigateMode('add-product');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Product
        </button>
      </div>

      {successMsg && (
        <div className="rounded-lg bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-2.5 text-xs text-[#1E5631] flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg bg-[#FEF2F2] border border-[#F5C6C6] px-4 py-2.5 text-xs text-[#B42318]">
          {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Submitted', value: counts.ALL },
          { label: 'Pending Approval', value: counts.PENDING },
          { label: 'Approved', value: counts.APPROVED },
          { label: 'Rejected', value: counts.REJECTED },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#56635A]">{kpi.label}</p>
            <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              statusFilter === tab
                ? 'bg-[#1E5631] border-[#1E5631] text-white'
                : 'bg-white border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
            }`}
          >
            {tab === 'ALL'
              ? `All (${counts.ALL})`
              : tab === 'PENDING'
              ? `Pending (${counts.PENDING})`
              : tab === 'APPROVED'
              ? `Approved (${counts.APPROVED})`
              : `Rejected (${counts.REJECTED})`}
          </button>
        ))}
      </div>

      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-3">
          <p className="font-medium text-[#18221B]">
            {products.length === 0
              ? 'You have not submitted any products yet'
              : 'No products match this status filter'}
          </p>
          <p className="text-xs text-[#56635A]">
            Submit fresh vegetables, fruits, grains, or homemade agricultural goods for Admin approval.
          </p>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onNavigateMode('add-product');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1E5631] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Submit your first product
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProducts.map((item) => (
            <article
              key={item.productId}
              className="bg-white border border-[#E3E6DF] rounded-xl p-4 flex flex-col gap-3"
            >
              <div className="flex gap-3.5">
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                  <SmartImage
                    src={item.images?.[0] || ''}
                    alt={item.productName}
                    fallbackLabel={item.productName}
                    productTitle={item.productName}
                    category={item.category}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#18221B] truncate">
                      {item.productName}
                    </h3>
                    {statusBadge(item.approvalStatus)}
                  </div>
                  <p className="text-xs text-[#56635A]">{item.category}</p>
                  <p className="text-xs font-mono text-[#18221B]">
                    ₹{item.expectedPrice.toLocaleString('en-IN')} · {item.quantity} {item.unit}
                  </p>
                  <p className="text-[11px] text-[#56635A] truncate inline-flex items-center gap-1 max-w-full">
                    <MapPin className="w-3 h-3 shrink-0 text-[#1E5631]" />
                    {item.location}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#56635A] line-clamp-2">{item.description}</p>

              {item.approvalStatus === 'REJECTED' && item.rejectionReason && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#F5C6C6] px-3 py-2 text-xs text-[#B42318]">
                  <strong>Rejection reason:</strong> {item.rejectionReason}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E3E6DF] text-[11px] text-[#56635A]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3 h-3" /> {item.contactNumber}
                  </span>
                  <span>Submitted {formatDate(item.createdAt)}</span>
                </div>

                <div className="flex items-center gap-2">
                  {(item.approvalStatus === 'PENDING' || item.approvalStatus === 'REJECTED') && (
                    <button
                      type="button"
                      onClick={() => handleStartEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#E3E6DF] rounded-md text-[#18221B] hover:border-[#1E5631] hover:text-[#1E5631] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      {item.approvalStatus === 'REJECTED' ? 'Edit & Resubmit' : 'Edit'}
                    </button>
                  )}
                  {item.approvalStatus === 'PENDING' && (
                    confirmDeleteId === item.productId ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleConfirmDelete(item.productId)}
                          className="px-2.5 py-1 text-xs font-medium bg-[#B42318] text-white rounded-md cursor-pointer disabled:opacity-60"
                        >
                          {deleting ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs text-[#56635A] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.productId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#F5C6C6] rounded-md text-[#B42318] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    )
                  )}
                  {item.approvalStatus === 'APPROVED' && (
                    <span className="text-[11px] text-[#1E5631] font-medium">
                      Live on marketplace
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
