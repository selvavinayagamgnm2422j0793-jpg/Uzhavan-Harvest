import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, Check, Download, Eye, History, ImagePlus, MapPin, Pencil, Sparkles, Trash2, X } from 'lucide-react';
import { MEDIA_ASSETS, ORDER_STAGES } from '../data/seedCatalog';
import {
  formatPublicLocation,
  isValidPinCode,
  slugifyLocationId,
  makeDistrictId,
  type MergedIndiaLocations,
} from '../data/indiaLocations';
import {
  FOOD_CATEGORIES,
  PRICING_UNITS,
  QUALITY_GRADES,
  getCategoryBySlug,
} from '../data/foodCategories';
import {
  adjustProductStock,
  deleteProductListing,
  fetchProductApprovalHistory,
  formatProductPermissionError,
  makeSafeId,
  markNotificationRead,
  submitFarmerApplication,
  updateFarmProfileDetails,
  updateOrderStatus,
  updateProductPriceAndMoq,
  uploadFarmerProductImages,
  upsertProductListing,
} from '../services/firestoreService';
import type {
  Category,
  FarmerProfile,
  InventoryLog,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  Product,
  ProductApprovalHistory,
  UserProfile,
} from '../types';
import { IndiaLocationPicker, type LocationValue } from './IndiaLocationPicker';
import { SmartImage } from './SmartImage';

export type FarmerSection =
  | 'overview'
  | 'add-product'
  | 'products'
  | 'approval-status'
  | 'prices'
  | 'inventory'
  | 'orders'
  | 'support'
  | 'notifications'
  | 'reports'
  | 'revenue'
  | 'profile';

interface FarmerDashboardProps {
  activeSection: FarmerSection;
  onNavigateSection: (section: FarmerSection) => void;
  onOpenAiAdvisor: () => void;
  currentUserId: string;
  currentUserName: string;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  categories: Category[];
  myFarmers: FarmerProfile[];
  myProducts: Product[];
  farmerOrders: OrderRecord[];
  inventoryLogs: InventoryLog[];
  notifications: NotificationItem[];
  indiaLocations: MergedIndiaLocations;
}

function resolveInitialLocationValue(
  indiaLocations: MergedIndiaLocations,
  source?: {
    state?: string;
    stateCode?: string;
    district?: string;
    districtCode?: string;
    taluk?: string;
    village?: string;
    pinCode?: string;
    latitude?: number | null;
    longitude?: number | null;
    serviceablePinCodes?: string[];
  },
  privateFarmAddress?: string
): LocationValue {
  const matchedState = source?.state
    ? indiaLocations.states.find(
        (s) => s.stateName.toLowerCase() === source.state!.toLowerCase()
      )
    : undefined;
  const stateId = matchedState?.stateId || (source?.state ? slugifyLocationId(source.state) : '');
  const districtId =
    stateId && source?.district
      ? (indiaLocations.districtsByState.get(stateId) || []).find(
          (d) => d.districtName.toLowerCase() === source.district!.toLowerCase()
        )?.districtId || makeDistrictId(stateId, source.district)
      : '';
  return {
    country: 'India',
    stateId,
    state: matchedState?.stateName || source?.state || '',
    stateCode: matchedState?.stateCode || source?.stateCode || '',
    districtId,
    district: source?.district || '',
    districtCode: source?.districtCode || '',
    taluk: source?.taluk || '',
    village: source?.village || '',
    farmAddress: privateFarmAddress || '',
    pinCode: source?.pinCode || '',
    latitude: source?.latitude ?? null,
    longitude: source?.longitude ?? null,
    serviceablePinCodes: (source?.serviceablePinCodes || []).join(', '),
  };
}

export const FarmerDashboard: React.FC<FarmerDashboardProps> = ({
  activeSection,
  onNavigateSection,
  onOpenAiAdvisor,
  currentUserId,
  currentUserName,
  userProfile,
  isAdmin,
  categories,
  myFarmers,
  myProducts,
  farmerOrders,
  inventoryLogs,
  notifications,
  indiaLocations,
}) => {
  const activeFarm = myFarmers.find((f) => f.status === 'approved') || myFarmers[0] || null;
  const [selectedProductFarmId, setSelectedProductFarmId] = useState<string>(activeFarm?.id || '');

  // Onboarding state
  const [farmName, setFarmName] = useState('');
  const [applyLoc, setApplyLoc] = useState<LocationValue>(() =>
    resolveInitialLocationValue(indiaLocations, userProfile || undefined, userProfile?.farmAddress || '')
  );
  const [specialty, setSpecialty] = useState('Organic Rice & Vegetables');
  const [bio, setBio] = useState('');
  const [acres, setAcres] = useState(5);
  const [docType, setDocType] = useState<'land_patta' | 'identity_card' | 'organic_certificate' | 'bank_passbook'>('land_patta');
  const [docNumberMasked, setDocNumberMasked] = useState('');
  const [applyMsg, setApplyMsg] = useState('');
  const [applyErr, setApplyErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Profile edit state
  const [pfName, setPfName] = useState(activeFarm?.farmName || '');
  const [pfFarmer, setPfFarmer] = useState(activeFarm?.farmerName || '');
  const [pfLoc, setPfLoc] = useState<LocationValue>(() =>
    resolveInitialLocationValue(indiaLocations, activeFarm || undefined, userProfile?.farmAddress || '')
  );
  const [pfSpecialty, setPfSpecialty] = useState(activeFarm?.specialty || '');
  const [pfBio, setPfBio] = useState(activeFarm?.bio || '');
  const [pfAcres, setPfAcres] = useState(activeFarm?.acres || 1);
  const [pfMsg, setPfMsg] = useState('');
  const [pfErr, setPfErr] = useState('');

  // Product form state
  const mergedCategories = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; subcategories: string[] }>();
    for (const fc of FOOD_CATEGORIES) {
      map.set(fc.slug, { slug: fc.slug, name: fc.name, subcategories: fc.subcategories });
    }
    for (const c of categories) {
      if (!map.has(c.slug)) {
        map.set(c.slug, { slug: c.slug, name: c.name, subcategories: [] });
      }
    }
    return Array.from(map.values());
  }, [categories]);

  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pCategory, setPCategory] = useState('vegetables');
  const [pSubcategory, setPSubcategory] = useState('Tomato');
  const [pCustomSubcat, setPCustomSubcat] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState(120);
  const [pUnit, setPUnit] = useState('kg');
  const [pStockUnit, setPStockUnit] = useState('kg');
  const [pMinOrder, setPMinOrder] = useState(1);
  const [pStock, setPStock] = useState(50);
  const [pThreshold, setPThreshold] = useState(15);
  const [pQuality, setPQuality] = useState<string>(QUALITY_GRADES[0]);
  const [pFarmingType, setPFarmingType] = useState<'organic' | 'conventional'>('organic');
  const [pOrganic, setPOrganic] = useState(true);
  const [pImage, setPImage] = useState<string>('');
  const [pImages, setPImages] = useState<string[]>([]);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [pHarvest, setPHarvest] = useState(new Date().toISOString().slice(0, 10));
  const [pExpiry, setPExpiry] = useState('');
  const [pLocation, setPLocation] = useState(activeFarm?.location || activeFarm?.district || '');
  const [pDeliveryAvailable, setPDeliveryAvailable] = useState(true);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [formMsg, setFormMsg] = useState('');
  const [formError, setFormError] = useState('');
  const [approvalHistory, setApprovalHistory] = useState<ProductApprovalHistory[]>([]);

  // Inline price draft map
  const [priceDrafts, setPriceDrafts] = useState<Record<string, { price: number; moq: number }>>({});
  const [priceSavedId, setPriceSavedId] = useState('');

  useEffect(() => {
    if (!activeFarm) return;
    setSelectedProductFarmId((prev) => {
      const existing = myFarmers.find((f) => f.id === prev);
      if (existing && (existing.status === 'approved' || activeFarm.status !== 'approved')) {
        return existing.id;
      }
      return activeFarm.id;
    });
    setPfName(activeFarm.farmName);
    setPfFarmer(activeFarm.farmerName);
    setPfLoc(
      resolveInitialLocationValue(
        indiaLocations,
        activeFarm,
        activeFarm.ownerId === currentUserId ? userProfile?.farmAddress || '' : ''
      )
    );
    setPfSpecialty(activeFarm.specialty);
    setPfBio(activeFarm.bio);
    setPfAcres(activeFarm.acres);
    setPLocation((prev) => prev || activeFarm.location || activeFarm.district);
  }, [activeFarm, indiaLocations, currentUserId, userProfile?.farmAddress]);

  useEffect(() => {
    if (activeSection !== 'products' && activeSection !== 'approval-status' && activeSection !== 'overview') return;
    fetchProductApprovalHistory({ farmerOwnerId: currentUserId })
      .then((rows) => setApprovalHistory(rows as ProductApprovalHistory[]))
      .catch(() => setApprovalHistory([]));
  }, [activeSection, currentUserId]);

  const revenueStats = useMemo(() => {
    const valid = farmerOrders.filter((o) => o.status !== 'cancelled');
    const gross = valid.reduce((s, o) => s + o.subtotal, 0);
    const commission = valid.reduce((s, o) => s + o.commissionAmount, 0);
    const pending = farmerOrders.filter((o) => o.status === 'placed' || o.status === 'confirmed').length;
    const lowStock = myProducts.filter((p) => p.stockQty <= p.lowStockThreshold).length;
    const delivered = farmerOrders.filter((o) => o.status === 'delivered').length;
    return { gross, commission, net: gross - commission, pending, lowStock, delivered };
  }, [farmerOrders, myProducts]);

  const productSalesChart = useMemo(() => {
    return myProducts.slice(0, 8).map((p) => ({
      name: p.title.split(' ').slice(0, 2).join(' '),
      sold: p.soldCount,
      stock: p.stockQty,
      revenue: p.soldCount * p.pricePerUnit,
    }));
  }, [myProducts]);

  const validateIndiaLocation = (loc: LocationValue, requireAddress: boolean): string | null => {
    if (!loc.stateId || !loc.state) return 'Please select a State or Union Territory.';
    if (!loc.districtId || !loc.district) return 'Please select a valid District under the selected State.';
    const validDistrict = (indiaLocations.districtsByState.get(loc.stateId) || []).some(
      (d) => d.districtId === loc.districtId && d.isActive
    );
    if (!validDistrict) return 'The selected District does not belong to the chosen State / UT.';
    if (!loc.taluk.trim()) return 'Please select or enter a Taluk / Tehsil / Mandal.';
    if (!loc.village.trim()) return 'Please enter your Village / Town.';
    if (!isValidPinCode(loc.pinCode)) return 'Please enter a valid 6-digit Indian PIN code.';
    if (requireAddress && !(loc.farmAddress || '').trim()) {
      return 'Please provide your full farm address (kept strictly private).';
    }
    return null;
  };

  const handleApplyFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyMsg('');
    setApplyErr('');
    const locError = validateIndiaLocation(applyLoc, true);
    if (locError) {
      setApplyErr(locError);
      return;
    }
    setSubmitting(true);
    try {
      const publicSummary =
        formatPublicLocation({
          village: applyLoc.village,
          district: applyLoc.district,
          state: applyLoc.state,
        }) || applyLoc.district;
      await submitFarmerApplication({
        ownerId: currentUserId,
        farmName,
        farmerName: currentUserName || 'Farmer Partner',
        country: 'India',
        state: applyLoc.state,
        stateCode: applyLoc.stateCode,
        district: applyLoc.district,
        districtCode: applyLoc.districtCode,
        taluk: applyLoc.taluk.trim(),
        village: applyLoc.village.trim(),
        farmAddress: (applyLoc.farmAddress || '').trim(),
        pinCode: applyLoc.pinCode.trim(),
        latitude: applyLoc.latitude ?? null,
        longitude: applyLoc.longitude ?? null,
        serviceablePinCodes: applyLoc.serviceablePinCodes || '',
        location: publicSummary,
        specialty,
        bio,
        acres,
        imageUrl: MEDIA_ASSETS.farmer,
        docType,
        docNumberMasked,
      });
      setApplyMsg('Farm application submitted with verified India location. Administration will review your profile.');
      setFarmName('');
      setBio('');
      setDocNumberMasked('');
    } catch (err) {
      setApplyErr(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditProduct = (prod: Product) => {
    const catDef = getCategoryBySlug(prod.categorySlug);
    const hasSub = Boolean(prod.subcategory && catDef?.subcategories.includes(prod.subcategory));
    setEditingProd(prod);
    setPTitle(prod.title);
    setPCategory(prod.categorySlug);
    if (prod.subcategory) {
      if (hasSub) {
        setPSubcategory(prod.subcategory);
        setPCustomSubcat('');
      } else {
        setPSubcategory('__custom__');
        setPCustomSubcat(prod.subcategory);
      }
    } else {
      setPSubcategory(catDef?.subcategories[0] || '');
      setPCustomSubcat('');
    }
    setPDesc(prod.description);
    setPPrice(prod.pricePerUnit);
    setPUnit(prod.unit);
    setPStockUnit(prod.stockUnit || prod.unit);
    setPMinOrder(prod.minOrderQty);
    setPStock(prod.stockQty);
    setPThreshold(prod.lowStockThreshold);
    setPQuality(prod.quality || QUALITY_GRADES[0]);
    const fType = prod.farmingType || (prod.organic ? 'organic' : 'conventional');
    setPFarmingType(fType);
    setPOrganic(fType === 'organic');
    setPImage(prod.imageUrl || '');
    const initialImgs = Array.from(
      new Set([prod.imageUrl, ...(prod.images || [])].filter((u): u is string => Boolean(u && u.trim())))
    );
    setPImages(initialImgs);
    setPendingUploadFiles([]);
    setUploadProgressText('');
    setCustomImageUrl('');
    setPHarvest(prod.harvestDate);
    setPExpiry(prod.expiryDate || '');
    setPLocation(prod.location || activeFarm?.location || '');
    setSelectedProductFarmId(prod.farmerId || activeFarm?.id || '');
    setPDeliveryAvailable(prod.deliveryAvailable ?? true);
    setFormMsg('');
    setFormError('');
    onNavigateSection('add-product');
  };

  const resetProductForm = () => {
    setEditingProd(null);
    setPTitle('');
    setPCategory('vegetables');
    setPSubcategory('Tomato');
    setPCustomSubcat('');
    setPDesc('');
    setPPrice(120);
    setPUnit('kg');
    setPStockUnit('kg');
    setPMinOrder(1);
    setPStock(50);
    setPThreshold(15);
    setPQuality(QUALITY_GRADES[0]);
    setPFarmingType('organic');
    setPOrganic(true);
    setPImage('');
    setPImages([]);
    setPendingUploadFiles([]);
    setUploadProgressText('');
    setCustomImageUrl('');
    setPHarvest(new Date().toISOString().slice(0, 10));
    setPExpiry('');
    setPLocation(activeFarm?.location || activeFarm?.district || '');
    setPDeliveryAvailable(true);
    setFormError('');
  };

  const handleAddImageUrl = () => {
    const trimmed = customImageUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('/src/assets/')) {
      setFormError('Please enter a valid https:// or http:// image URL.');
      return;
    }
    if (trimmed.length >= 600) {
      setFormError(`Image URL must be under 600 characters (currently ${trimmed.length}). Please upload the image directly or use a shorter link.`);
      return;
    }
    if (pImages.length >= 6) {
      setFormError('Maximum 6 images allowed per product.');
      return;
    }
    setFormError('');
    if (!pImages.includes(trimmed)) {
      setPImages((prev) => [...prev, trimmed]);
      setPImage(pImages[0] || trimmed);
    }
    setCustomImageUrl('');
  };

  const selectedProductFarm =
    myFarmers.find((f) => f.id === selectedProductFarmId) || activeFarm;

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductFarm) return;
    if (!isAdmin && selectedProductFarm.status !== 'approved') {
      setFormError(
        'Your farm profile must be approved by an administrator before you can upload product images or submit listings.'
      );
      return;
    }
    setFormError('');
    setFormMsg('');
    try {
      const isNewProduct = !editingProd;
      const targetProductId = editingProd?.id || makeSafeId('prod');
      let uploadedUrls: string[] = [];
      if (pendingUploadFiles.length > 0) {
        setUploadingImages(true);
        setUploadProgressText(`Uploading 0/${pendingUploadFiles.length} photos...`);
        uploadedUrls = await uploadFarmerProductImages(
          pendingUploadFiles,
          currentUserId,
          targetProductId,
          (done, total) => setUploadProgressText(`Uploading ${done}/${total} photos...`),
          selectedProductFarm.id
        );
      }

      const finalImages = Array.from(
        new Set([...pImages, ...uploadedUrls].filter((u) => Boolean(u && u.trim())))
      ).slice(0, 6);
      const primaryImg = finalImages[0] || pImage || '';
      const finalSubcategory =
        pSubcategory === '__custom__' ? pCustomSubcat.trim() : pSubcategory.trim();
      const autoPublicLocation =
        formatPublicLocation({
          village: selectedProductFarm.village,
          district: selectedProductFarm.district,
          state: selectedProductFarm.state,
        }) ||
        pLocation ||
        selectedProductFarm.location ||
        selectedProductFarm.district;
      const autoFullLocation =
        formatPublicLocation({
          village: selectedProductFarm.village,
          taluk: selectedProductFarm.taluk,
          district: selectedProductFarm.district,
          state: selectedProductFarm.state,
        }) || autoPublicLocation;

      await upsertProductListing({
        id: targetProductId,
        isNew: isNewProduct,
        previousStatus: editingProd?.status,
        previousApprovalStatus: editingProd?.approvalStatus,
        farmer: selectedProductFarm,
        ownerId: currentUserId,
        isAdmin,
        title: pTitle,
        categorySlug: pCategory,
        subcategory: finalSubcategory,
        location: autoPublicLocation,
        state: selectedProductFarm.state,
        stateCode: selectedProductFarm.stateCode,
        district: selectedProductFarm.district,
        districtCode: selectedProductFarm.districtCode,
        taluk: selectedProductFarm.taluk,
        village: selectedProductFarm.village,
        pinCode: selectedProductFarm.pinCode,
        farmLocation: autoFullLocation,
        latitude: selectedProductFarm.latitude ?? null,
        longitude: selectedProductFarm.longitude ?? null,
        serviceablePinCodes: selectedProductFarm.serviceablePinCodes,
        description: pDesc,
        pricePerUnit: pPrice,
        unit: pUnit,
        minOrderQty: pMinOrder,
        stockQty: pStock,
        stockUnit: pStockUnit || pUnit,
        lowStockThreshold: pThreshold,
        quality: pQuality,
        farmingType: pFarmingType,
        organic: pFarmingType === 'organic',
        imageUrl: primaryImg,
        images: finalImages,
        harvestDate: pHarvest,
        expiryDate: pExpiry,
        deliveryAvailable: pDeliveryAvailable,
      });
      setPImages(finalImages);
      setPImage(primaryImg);
      setPendingUploadFiles([]);
      setUploadProgressText('');
      setFormMsg(
        editingProd
          ? 'Product updated and live in the Customer Marketplace.'
          : 'Product published! It is now live in the Customer Marketplace.'
      );
      if (!editingProd) resetProductForm();
      fetchProductApprovalHistory({ farmerOwnerId: currentUserId })
        .then((rows) => setApprovalHistory(rows as ProductApprovalHistory[]))
        .catch(() => {});
    } catch (err) {
      setFormError(formatProductPermissionError(err, 'Unable to save product.'));
    } finally {
      setUploadingImages(false);
      setUploadProgressText('');
    }
  };

  const exportSalesCsv = () => {
    const header = ['Order Number', 'Buyer', 'Product', 'Qty', 'Subtotal INR', 'Commission INR', 'Net INR', 'Status'];
    const rows = farmerOrders.map((o) => [
      o.orderNumber,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.productTitle.replace(/"/g, '""')}"`,
      o.quantity,
      o.subtotal,
      o.commissionAmount,
      Math.max(0, o.subtotal - o.commissionAmount),
      o.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `farm-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!activeFarm) {
    return (
      <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 sm:p-8 max-w-2xl space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#18221B]">
            Register Your Farm
          </h2>
          <p className="text-sm text-[#56635A]">
            Submit farm location details and verification document metadata to begin selling directly to customers.
          </p>
        </div>

        <form onSubmit={handleApplyFarm} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Farm name *</span>
              <input
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder="e.g., Cauvery Green Acres"
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Primary specialty *</span>
              <input
                required
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Farm area (acres) *</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                required
                value={acres}
                onChange={(e) => setAcres(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Verification document</span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as typeof docType)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
              >
                <option value="land_patta">Land Patta / Chitta</option>
                <option value="identity_card">Identity Card</option>
                <option value="organic_certificate">Organic Certificate</option>
                <option value="bank_passbook">Bank Passbook Reference</option>
              </select>
            </label>
          </div>

          <div className="pt-2 border-t border-[#E3E6DF] space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#56635A]">
              Official India Farm Location
            </h3>
            <IndiaLocationPicker
              locations={indiaLocations}
              value={applyLoc}
              onChange={setApplyLoc}
              showAddress
              showCoordinates
              showServiceablePins
              required
            />
          </div>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Masked document reference *</span>
            <input
              required
              value={docNumberMasked}
              onChange={(e) => setDocNumberMasked(e.target.value)}
              placeholder="PATTA-XXXX-2041"
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>About your farming practices *</span>
            <textarea
              required
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
            />
          </label>

          {applyErr && (
            <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
              {applyErr}
            </p>
          )}
          {applyMsg && (
            <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-3 py-2">
              {applyMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit farm application'}
          </button>
        </form>
      </div>
    );
  }

  const headings: Record<FarmerSection, { title: string; subtitle: string }> = {
    overview: { title: activeFarm.farmName, subtitle: `${activeFarm.location} · Verified grower workspace.` },
    'add-product': { title: editingProd ? 'Edit Harvest Listing' : 'Add Products', subtitle: 'Publish fresh seasonal produce directly to the Customer Marketplace.' },
    products: { title: 'My Products', subtitle: 'Manage live listings, prices, stock, and availability.' },
    'approval-status': { title: 'Product Status', subtitle: 'Overview of your live, out-of-stock, and deactivated listings.' },
    prices: { title: 'Manage Prices', subtitle: 'Adjust unit rates and minimum order quantities inline — updates go live immediately.' },
    inventory: { title: 'Inventory Management', subtitle: 'Track real-time stock, low-stock alerts, and stock ledger logs.' },
    orders: { title: 'Manage Orders', subtitle: 'Accept incoming orders and update fulfillment status live.' },
    support: { title: 'Customer Support', subtitle: 'Order alerts, buyer inquiries, and bilingual AI crop guidance.' },
    notifications: { title: 'Notifications', subtitle: 'Real-time updates on orders, stock levels, and marketplace activity.' },
    reports: { title: 'Sales Reports', subtitle: 'Earnings breakdown, product volume, and CSV exports.' },
    revenue: { title: 'Revenue & Earnings', subtitle: 'Detailed gross sales, platform fees, net payouts, and order ledger.' },
    profile: { title: 'My Profile', subtitle: 'Keep your farm story, acreage, and district info up to date.' },
  };

  const head = headings[activeSection];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E6DF] pb-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">{head.title}</h2>
          <p className="text-sm text-[#56635A]">{head.subtitle}</p>
        </div>
        {activeSection === 'reports' && (
          <button
            onClick={exportSalesCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        )}
      </div>

      {activeSection === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Live listings', value: myProducts.filter((p) => p.status === 'active' && p.isActive !== false && p.stockQty > 0).length },
              { label: 'Out of stock / Inactive', value: myProducts.filter((p) => p.status !== 'active' || p.isActive === false || p.stockQty <= 0).length },
              { label: 'Net earnings', value: `₹${Math.round(revenueStats.net).toLocaleString('en-IN')}` },
              { label: 'Unread alerts', value: notifications.filter((n) => !n.read).length },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
                <p className="text-xs text-[#56635A]">{kpi.label}</p>
                <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          {notifications.some((n) => !n.read) && (
            <div className="bg-[#EAF2EC] border border-[#C6DBC9] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-[#18221B]">
                <Bell className="w-4 h-4 text-[#1E5631] shrink-0" />
                <span>
                  You have <strong>{notifications.filter((n) => !n.read).length}</strong> unread notification(s) about orders or stock levels.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('support')}
                className="px-3 py-1.5 text-xs font-medium bg-[#1E5631] text-white rounded-md cursor-pointer"
              >
                View notifications
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#18221B]">Sales vs Remaining Stock</h3>
              {productSalesChart.length === 0 ? (
                <p className="text-sm text-[#56635A] py-12 text-center">Add listings to view demand performance.</p>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={productSalesChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E3E6DF" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#56635A' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#56635A' }} />
                      <Tooltip />
                      <Bar dataKey="sold" name="Units sold" fill="#1E5631" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="stock" name="Available" fill="#C6DBC9" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#18221B]">Earnings Breakdown</h3>
              <div className="divide-y divide-[#E3E6DF] text-sm">
                <div className="py-3 flex justify-between">
                  <span className="text-[#56635A]">Gross harvest sales</span>
                  <span className="font-mono tabular-nums">₹{revenueStats.gross.toLocaleString('en-IN')}</span>
                </div>
                <div className="py-3 flex justify-between">
                  <span className="text-[#56635A]">Platform commission</span>
                  <span className="font-mono tabular-nums text-[#B4690E]">−₹{revenueStats.commission.toLocaleString('en-IN')}</span>
                </div>
                <div className="py-3 flex justify-between font-semibold text-[#18221B]">
                  <span>Net farmer payout</span>
                  <span className="font-mono tabular-nums">₹{revenueStats.net.toLocaleString('en-IN')}</span>
                </div>
                <div className="py-3 flex justify-between">
                  <span className="text-[#56635A]">Delivered orders</span>
                  <span className="font-mono tabular-nums">{revenueStats.delivered}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'add-product' && (
        <div className="space-y-6">
          {!isAdmin && selectedProductFarm && selectedProductFarm.status !== 'approved' && (
            <div className="max-w-3xl rounded-xl bg-[#FEF6E6] border border-[#F5D693] px-4 py-3.5 text-xs text-[#7D4B06] space-y-1">
              <p className="font-semibold">Farm Profile Pending Admin Approval</p>
              <p>
                Your farm profile (<strong>{selectedProductFarm.farmName}</strong>) is currently <strong>{selectedProductFarm.status}</strong>. Once an administrator approves your farm profile and activates your farmer account, you can publish products directly to the Customer Marketplace.
              </p>
            </div>
          )}
          <form onSubmit={handleSaveProduct} className="bg-white border border-[#E3E6DF] rounded-xl p-6 sm:p-8 max-w-3xl space-y-5">
            <div className="rounded-lg bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-3 text-xs text-[#1E5631]">
              {editingProd ? (
                <>
                  <strong>Direct updates:</strong> Your changes to price, stock, photos, and details go live in the Customer Marketplace immediately when you save.
                </>
              ) : (
                <>
                  <strong>Direct publishing:</strong> Approved farmers publish directly to the Customer Marketplace as soon as you click <strong>Publish Product</strong>.
                </>
              )}
            </div>

            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Product name</span>
              <input
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="e.g., Fresh Country Tomato (Naatu Thakkali)"
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Food category</span>
                <select
                  value={pCategory}
                  onChange={(e) => {
                    const nextSlug = e.target.value;
                    setPCategory(nextSlug);
                    const def = getCategoryBySlug(nextSlug);
                    setPSubcategory(def?.subcategories[0] || '__custom__');
                    setPCustomSubcat('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
                >
                  {mergedCategories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Subcategory / Crop</span>
                <select
                  value={pSubcategory}
                  onChange={(e) => setPSubcategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
                >
                  {(getCategoryBySlug(pCategory)?.subcategories || []).map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                  <option value="__custom__">Other (enter custom)</option>
                </select>
              </label>

              {pSubcategory === '__custom__' && (
                <label className="sm:col-span-2 space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Custom subcategory name</span>
                  <input
                    required
                    value={pCustomSubcat}
                    onChange={(e) => setPCustomSubcat(e.target.value)}
                    placeholder="e.g., Red Banana, Foxtail Millet"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                  />
                </label>
              )}

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Your selling price (₹)</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
                />
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Pricing unit</span>
                <select
                  value={pUnit}
                  onChange={(e) => {
                    setPUnit(e.target.value);
                    setPStockUnit(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
                >
                  {PRICING_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Available stock quantity</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={pStock}
                  onChange={(e) => setPStock(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
                />
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Stock unit</span>
                <select
                  value={pStockUnit}
                  onChange={(e) => setPStockUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
                >
                  {PRICING_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Quality / Grade</span>
                <select
                  value={pQuality}
                  onChange={(e) => setPQuality(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal bg-white"
                >
                  {QUALITY_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Farming type</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3EE] rounded-lg">
                  {(['organic', 'conventional'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setPFarmingType(type);
                        setPOrganic(type === 'organic');
                      }}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                        pFarmingType === type
                          ? 'bg-white text-[#1E5631] shadow-sm'
                          : 'text-[#56635A] hover:text-[#18221B]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Harvest / Manufacturing date</span>
                <input
                  type="date"
                  required
                  value={pHarvest}
                  onChange={(e) => setPHarvest(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                />
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Expiry / Best before date (optional)</span>
                <input
                  type="date"
                  value={pExpiry}
                  onChange={(e) => setPExpiry(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                />
              </label>

              <div className="sm:col-span-2 rounded-xl border border-[#E3E6DF] bg-[#F8F8F5] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#18221B] inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1E5631]" />
                    Auto-attached Public Farm Location
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('profile')}
                    className="text-[11px] font-medium text-[#1E5631] hover:underline cursor-pointer"
                  >
                    Edit farm location
                  </button>
                </div>
                {myFarmers.length > 1 && (
                  <select
                    value={selectedProductFarm?.id || ''}
                    onChange={(e) => setSelectedProductFarmId(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E3E6DF] rounded-lg"
                  >
                    {myFarmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.farmName} — {formatPublicLocation({ village: f.village, district: f.district, state: f.state }) || f.location}
                      </option>
                    ))}
                  </select>
                )}
                <p className="text-xs text-[#56635A]">
                  {formatPublicLocation({
                    village: selectedProductFarm?.village,
                    taluk: selectedProductFarm?.taluk,
                    district: selectedProductFarm?.district,
                    state: selectedProductFarm?.state,
                  }) || selectedProductFarm?.location || pLocation}
                  {selectedProductFarm?.pinCode ? ` · PIN ${selectedProductFarm.pinCode}` : ''}
                </p>
                <p className="text-[10px] text-[#6A766E]">
                  Your full private street address is never exposed on public product listings.
                </p>
              </div>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Min order qty</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={pMinOrder}
                  onChange={(e) => setPMinOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
                />
              </label>

              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Low-stock alert at</span>
                <input
                  type="number"
                  min={0}
                  required
                  value={pThreshold}
                  onChange={(e) => setPThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
                />
              </label>

              <label className="flex items-center gap-2.5 text-xs font-medium text-[#18221B] pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pDeliveryAvailable}
                  onChange={(e) => setPDeliveryAvailable(e.target.checked)}
                />
                <span>Direct farm delivery available</span>
              </label>
            </div>

            {/* Multiple Product Images Manager — Direct Firebase Storage Upload */}
            <div className="space-y-3 border border-[#E3E6DF] rounded-xl p-4 bg-[#F8F8F5]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18221B] inline-flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-[#1E5631]" />
                  Product Photos ({pImages.length + pendingUploadFiles.length}/6)
                </span>
                <span className="text-[11px] text-[#56635A]">
                  Upload real photos of your exact product (JPG, PNG, WebP · max 5 MB each)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1E5631] hover:bg-[#164225] text-white rounded-lg cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Upload Photos from Device
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    multiple
                    disabled={uploadingImages || pImages.length + pendingUploadFiles.length >= 6}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (files.length === 0) return;
                      const remaining = 6 - pImages.length - pendingUploadFiles.length;
                      if (remaining <= 0) {
                        setFormError('Maximum 6 images allowed per product.');
                        return;
                      }
                      const chosen = files.slice(0, remaining);
                      for (const f of chosen) {
                        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(f.type)) {
                          setFormError(`"${f.name}" must be JPG, PNG, or WebP.`);
                          return;
                        }
                        if (f.size > 5 * 1024 * 1024) {
                          setFormError(`"${f.name}" exceeds the 5 MB limit.`);
                          return;
                        }
                      }
                      setFormError('');
                      setPendingUploadFiles((prev) => [...prev, ...chosen]);
                    }}
                    className="hidden"
                  />
                </label>
                {uploadProgressText && (
                  <span className="text-xs font-medium text-[#1E5631]">{uploadProgressText}</span>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="Or paste an https:// image URL..."
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E3E6DF] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3 py-1.5 text-xs font-medium bg-[#18221B] text-white rounded-lg cursor-pointer"
                >
                  Add URL
                </button>
              </div>

              {pImages.length === 0 && pendingUploadFiles.length === 0 && (
                <p className="text-[11px] text-[#56635A] bg-white border border-dashed border-[#C8CFC4] rounded-lg p-3 text-center">
                  No photos added yet. Upload real images of this product so buyers see its exact appearance.
                </p>
              )}

              {(pImages.length > 0 || pendingUploadFiles.length > 0) && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                  {pImages.map((imgUrl, idx) => (
                    <div key={imgUrl} className="relative group aspect-square rounded-lg overflow-hidden border border-[#E3E6DF] bg-white">
                      <SmartImage src={imgUrl} alt={`Product photo ${idx + 1}`} className="w-full h-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#1E5631]/90 text-white text-[9px] font-semibold">
                          Cover
                        </span>
                      )}
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPImages((prev) => [imgUrl, ...prev.filter((u) => u !== imgUrl)]);
                            setPImage(imgUrl);
                          }}
                          className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] cursor-pointer"
                        >
                          Set Cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = pImages.filter((u) => u !== imgUrl);
                          setPImages(next);
                          setPImage(next[0] || '');
                        }}
                        aria-label="Remove image"
                        className="absolute top-1 right-1 p-0.5 rounded bg-black/70 text-white opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {pendingUploadFiles.map((file, fIdx) => (
                    <div key={`${file.name}-${fIdx}`} className="relative aspect-square rounded-lg overflow-hidden border border-[#1E5631] bg-white">
                      <img
                        src={URL.createObjectURL(file)}
                        alt={file.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#E6B34B] text-[#153B22] text-[9px] font-bold">
                        Pending Upload
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingUploadFiles((prev) => prev.filter((_, i) => i !== fIdx))
                        }
                        aria-label="Remove pending file"
                        className="absolute top-1 right-1 p-0.5 rounded bg-black/70 text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Detailed description</span>
              <textarea
                rows={3}
                required
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Describe variety, freshness, cultivation method, taste, and packaging..."
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
              />
            </label>

            {formMsg && <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-3 py-2">{formMsg}</p>}
            {formError && <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">{formError}</p>}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="submit"
                disabled={uploadingImages}
                className="px-5 py-2.5 text-sm font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {uploadingImages
                  ? uploadProgressText || 'Uploading photos...'
                  : editingProd
                  ? 'Save & Publish Changes'
                  : 'Publish Product'}
              </button>
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium bg-[#EAF2EC] text-[#1E5631] rounded-lg hover:bg-[#DCE9DF] cursor-pointer"
              >
                <Eye className="w-4 h-4" /> Preview before submit
              </button>
              {editingProd && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="px-4 py-2.5 text-sm font-medium border border-[#E3E6DF] rounded-lg cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>

          {/* Live Farmer Product Preview Modal */}
          {showPreviewModal && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white border border-[#E3E6DF] rounded-2xl max-w-lg w-full overflow-hidden shadow-xl">
                <div className="px-5 py-3.5 border-b border-[#E3E6DF] flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#56635A]">
                    Customer Storefront Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="p-1 text-[#56635A] hover:bg-[#F1F3EE] rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="aspect-[16/10] bg-[#F1F3EE]">
                  <SmartImage
                    src={pImages[0] || pImage}
                    alt={pTitle || 'Preview'}
                    productTitle={pTitle}
                    category={pCategory}
                    subcategory={pSubcategory === '__custom__' ? pCustomSubcat : pSubcategory}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs text-[#56635A]">
                    <span className="capitalize">{getCategoryBySlug(pCategory)?.name || pCategory}</span>
                    <span>·</span>
                    <span>{pSubcategory === '__custom__' ? pCustomSubcat || 'Custom' : pSubcategory}</span>
                    <span>·</span>
                    <span>{pLocation || activeFarm.location}</span>
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#18221B]">
                    {pTitle || 'Your Product Name'}
                  </h3>
                  <p className="text-xs text-[#1E5631] font-medium">
                    {activeFarm.farmName} · Grown by {activeFarm.farmerName}
                  </p>
                  <div className="flex items-baseline justify-between border-y border-[#E3E6DF] py-3">
                    <p className="font-mono text-2xl font-semibold text-[#18221B]">
                      ₹{Number(pPrice || 0).toLocaleString('en-IN')}
                      <span className="font-sans text-xs font-normal text-[#56635A]"> / {pUnit}</span>
                    </p>
                    <span className="text-xs text-[#56635A]">
                      {pStock} {pStockUnit || pUnit} available
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#56635A]">
                    <span>{pQuality}</span>
                    <span>·</span>
                    <span className="capitalize">{pFarmingType}</span>
                    <span>·</span>
                    <span>Harvested {pHarvest}</span>
                    {pExpiry && (
                      <>
                        <span>·</span>
                        <span>Best before {pExpiry}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{pDeliveryAvailable ? 'Delivery available' : 'Farm pickup only'}</span>
                  </div>
                  <p className="text-sm text-[#56635A] leading-relaxed">
                    {pDesc || 'Add a clear description to help customers understand freshness and quality.'}
                  </p>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(false)}
                      className="px-4 py-2 text-xs font-medium bg-[#18221B] text-white rounded-lg cursor-pointer"
                    >
                      Close preview
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeSection === 'products' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {myProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#56635A]">
                      No products listed yet. Use Add Products in the sidebar to publish your first listing.
                    </td>
                  </tr>
                ) : (
                  myProducts.map((p) => {
                    const isLive = p.status === 'active' && p.isActive !== false && p.stockQty > 0;
                    const isOutOfStock = p.status === 'out_of_stock' || (p.status === 'active' && p.stockQty <= 0);
                    const statusBadge = isLive
                      ? { label: 'Live', cls: 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]' }
                      : isOutOfStock
                      ? { label: 'Out of Stock', cls: 'bg-[#FEF6E6] text-[#9A5B06] border-[#F5D693]' }
                      : { label: 'Inactive', cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]' };
                    return (
                      <tr key={p.id} className="hover:bg-[#F8F8F5] align-top">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F1F3EE] shrink-0">
                              <SmartImage
                                src={p.imageUrl || p.images?.[0] || ''}
                                alt={p.title}
                                fallbackLabel={p.title}
                                productTitle={p.title}
                                category={p.categorySlug}
                                subcategory={p.subcategory}
                                fit="cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#18221B]">{p.title}</p>
                              <p className="text-[11px] text-[#56635A]">
                                {p.subcategory || p.categorySlug}{p.quality ? ` · ${p.quality}` : ''}
                              </p>
                              {!isLive && !isOutOfStock && p.rejectionReason && (
                                <p className="text-[11px] text-[#B42318] mt-0.5">
                                  Note: {p.rejectionReason}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#56635A] capitalize">{p.categorySlug}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">₹{p.pricePerUnit}/{p.unit}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{p.stockQty}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-md ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => startEditProduct(p)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#1E5631] hover:bg-[#EAF2EC] rounded cursor-pointer"
                            aria-label="Edit product"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => void deleteProductListing(p.id)}
                            className="p-1.5 text-[#56635A] hover:text-[#B42318] cursor-pointer"
                            aria-label="Delete product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221B] inline-flex items-center gap-2">
              <History className="w-4 h-4 text-[#1E5631]" />
              Product Approval History
            </h3>
            {approvalHistory.length === 0 ? (
              <p className="text-xs text-[#56635A] py-2">Approval events will appear here after submitting or editing products.</p>
            ) : (
              <div className="divide-y divide-[#E3E6DF] text-xs">
                {approvalHistory.slice(0, 12).map((h) => (
                  <div key={h.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-medium text-[#18221B]">{h.productTitle}</p>
                      <p className="text-[#56635A]">{h.reason}</p>
                    </div>
                    <span className="uppercase font-semibold text-[10px] tracking-wide px-2 py-0.5 rounded bg-[#F1F3EE] text-[#18221B]">
                      {h.action.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSection === 'prices' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-3 text-xs text-[#1E5631]">
            <strong>Farmer-controlled pricing:</strong> Only you can change your selling price. Updates take effect immediately in the Customer Marketplace.
          </div>
          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">Unit</th>
                <th className="py-3 px-4 font-medium">Price (₹)</th>
                <th className="py-3 px-4 font-medium">Min Order Qty</th>
                <th className="py-3 px-4 font-medium text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6DF]">
              {myProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#56635A]">No listings available to price.</td>
                </tr>
              ) : (
                myProducts.map((p) => {
                  const draft = priceDrafts[p.id] || { price: p.pricePerUnit, moq: p.minOrderQty };
                  return (
                    <tr key={p.id} className="hover:bg-[#F8F8F5]">
                      <td className="py-3 px-4 font-medium text-[#18221B]">{p.title}</td>
                      <td className="py-3 px-4 text-[#56635A]">{p.unit}</td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          min={1}
                          value={draft.price}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, price: Number(e.target.value) },
                            }))
                          }
                          className="w-28 px-2.5 py-1.5 text-sm font-mono border border-[#E3E6DF] rounded-md"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          min={1}
                          value={draft.moq}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, moq: Number(e.target.value) },
                            }))
                          }
                          className="w-20 px-2.5 py-1.5 text-sm font-mono border border-[#E3E6DF] rounded-md"
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={async () => {
                            await updateProductPriceAndMoq(p, draft.price, draft.moq, isAdmin);
                            setPriceSavedId(p.id);
                            window.setTimeout(() => setPriceSavedId(''), 2000);
                          }}
                          className="px-3.5 py-1.5 text-xs font-medium bg-[#1E5631] text-white rounded-md hover:bg-[#164225] cursor-pointer"
                        >
                          {priceSavedId === p.id ? 'Saved' : 'Update'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {activeSection === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221B]">Quick Stock Adjustment</h3>
            <div className="divide-y divide-[#E3E6DF]">
              {myProducts.map((p) => {
                const low = p.stockQty <= p.lowStockThreshold;
                return (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#18221B]">{p.title}</p>
                      <p className={`text-xs ${low ? 'text-[#B4690E] font-medium' : 'text-[#56635A]'}`}>
                        {p.stockQty} {p.unit} {low ? '· Low stock alert' : ''}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        void adjustProductStock({
                          product: p,
                          newQty: p.stockQty + 25,
                          actorId: currentUserId,
                          reason: 'restock',
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium border border-[#E3E6DF] rounded-lg hover:bg-[#EAF2EC] hover:text-[#1E5631] cursor-pointer whitespace-nowrap"
                    >
                      +25 {p.unit}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221B]">Recent Inventory Ledger</h3>
            <div className="divide-y divide-[#E3E6DF] text-xs">
              {inventoryLogs.length === 0 ? (
                <p className="text-[#56635A] py-4">No stock changes recorded yet.</p>
              ) : (
                inventoryLogs.slice(0, 12).map((log) => (
                  <div key={log.id} className="py-2.5 flex justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#18221B]">{log.productTitle}</p>
                      <p className="text-[#56635A] capitalize">{log.reason.replace(/_/g, ' ')}</p>
                    </div>
                    <span className={`font-mono tabular-nums font-medium ${log.changeQty < 0 ? 'text-[#B42318]' : 'text-[#1E5631]'}`}>
                      {log.changeQty > 0 ? `+${log.changeQty}` : log.changeQty} ({log.newQty})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'orders' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                <th className="py-3 px-4 font-medium">Order</th>
                <th className="py-3 px-4 font-medium">Buyer</th>
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6DF]">
              {farmerOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#56635A]">No incoming orders yet.</td>
                </tr>
              ) : (
                farmerOrders.map((o) => {
                  const locked = o.status === 'delivered' || o.status === 'cancelled';
                  return (
                    <tr key={o.id} className="hover:bg-[#F8F8F5]">
                      <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                      <td className="py-3 px-4 text-[#56635A]">{o.customerName} · {o.shippingCity}</td>
                      <td className="py-3 px-4 text-[#18221B]">
                        {o.productTitle} ({o.quantity} {o.unit})
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        ₹{o.totalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={locked}
                          value={o.status}
                          onChange={(e) =>
                            void updateOrderStatus({
                              order: o,
                              status: e.target.value as OrderStatus,
                              paymentStatus: e.target.value === 'delivered' ? 'paid' : o.paymentStatus,
                            })
                          }
                          className="text-xs border border-[#E3E6DF] rounded-md px-2.5 py-1.5 bg-white disabled:opacity-60"
                        >
                          {ORDER_STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeSection === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#18221B]">AI Farming & Order Support</h3>
            <p className="text-sm text-[#56635A] leading-relaxed">
              Get immediate bilingual guidance in Tamil or English on seasonal crop planning, soil nutrition, organic pest prevention, and post-harvest storage.
            </p>
            <button
              onClick={onOpenAiAdvisor}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" /> Open AI Agriculture Advisor
            </button>
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221B] flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#1E5631]" />
                Notifications
              </span>
              <span className="text-xs font-normal text-[#56635A]">
                {notifications.filter((n) => !n.read).length} unread
              </span>
            </h3>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#56635A]">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-[#E3E6DF]">
                {notifications.slice(0, 15).map((n) => (
                  <div
                    key={n.id}
                    className={`py-3 px-2 -mx-2 rounded-lg flex items-start justify-between gap-3 ${
                      n.read ? '' : 'bg-[#EAF2EC]/60'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-[#18221B]">{n.title}</p>
                      <p className="text-xs text-[#56635A]">{n.message}</p>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead(n.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1E5631] hover:bg-white rounded border border-[#C6DBC9] shrink-0 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSection === 'approval-status' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                label: 'Live in Marketplace',
                count: myProducts.filter((p) => p.status === 'active' && p.isActive !== false && p.stockQty > 0).length,
                tone: 'text-[#1E5631] bg-[#EAF2EC] border-[#C6DBC9]',
              },
              {
                label: 'Out of Stock',
                count: myProducts.filter((p) => p.status === 'out_of_stock' || (p.status === 'active' && p.stockQty <= 0)).length,
                tone: 'text-[#B4690E] bg-[#FEF6E6] border-[#F5D693]',
              },
              {
                label: 'Inactive',
                count: myProducts.filter((p) => p.status === 'rejected' || p.isActive === false).length,
                tone: 'text-[#B42318] bg-[#FEF3F2] border-[#FECDCA]',
              },
            ].map((card) => (
              <div key={card.label} className={`border rounded-xl p-5 ${card.tone}`}>
                <p className="text-xs font-medium opacity-90">{card.label}</p>
                <p className="font-mono text-2xl font-bold mt-1 tabular-nums">{card.count}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Price</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Notes</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {myProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#56635A]">
                      No products published yet.
                    </td>
                  </tr>
                ) : (
                  myProducts.map((p) => {
                    const isLive = p.status === 'active' && p.isActive !== false && p.stockQty > 0;
                    const isOutOfStock = p.status === 'out_of_stock' || (p.status === 'active' && p.stockQty <= 0);
                    return (
                      <tr key={p.id} className="hover:bg-[#F8F8F5] align-top">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F1F3EE] shrink-0">
                              <SmartImage
                                src={p.imageUrl || p.images?.[0] || ''}
                                alt={p.title}
                                fallbackLabel={p.title}
                                productTitle={p.title}
                                category={p.categorySlug}
                                subcategory={p.subcategory}
                                fit="cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#18221B]">{p.title}</p>
                              <p className="text-[11px] text-[#56635A] capitalize">{p.categorySlug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          ₹{p.pricePerUnit}/{p.unit}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-md ${
                            isLive
                              ? 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]'
                              : isOutOfStock
                              ? 'bg-[#FEF6E6] text-[#9A5B06] border-[#F5D693]'
                              : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                          }`}>
                            {isLive ? 'Live' : isOutOfStock ? 'Out of Stock' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#56635A] max-w-xs">
                          {isLive
                            ? 'Live in public marketplace.'
                            : isOutOfStock
                            ? 'Restock to display in marketplace.'
                            : p.rejectionReason || 'Deactivated by admin.'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            className="text-xs font-medium text-[#1E5631] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSection === 'notifications' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
          {notifications.length === 0 ? (
            <p className="p-10 text-sm text-[#56635A] text-center">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'bg-white' : 'bg-[#EAF2EC]/35'}`}>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-[#18221B]">{n.title}</p>
                  <p className="text-xs text-[#56635A]">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.id)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#1E5631] text-white rounded-md hover:bg-[#164225] shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeSection === 'revenue' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Gross Sales', value: `₹${Math.round(revenueStats.gross).toLocaleString('en-IN')}` },
              { label: 'Platform Fee', value: `₹${Math.round(revenueStats.commission).toLocaleString('en-IN')}` },
              { label: 'Net Earnings', value: `₹${Math.round(revenueStats.net).toLocaleString('en-IN')}` },
              { label: 'Delivered Orders', value: String(revenueStats.delivered) },
            ].map((stat) => (
              <div key={stat.label} className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
                <p className="text-xs text-[#56635A]">{stat.label}</p>
                <p className="font-mono text-2xl font-bold text-[#18221B] tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Order</th>
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium text-right">Subtotal</th>
                  <th className="py-3 px-4 font-medium text-right">Fee</th>
                  <th className="py-3 px-4 font-medium text-right">Net</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {farmerOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#56635A]">No revenue transactions yet.</td>
                  </tr>
                ) : (
                  farmerOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#F8F8F5]">
                      <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                      <td className="py-3 px-4 font-medium text-[#18221B]">{o.productTitle}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">₹{o.subtotal.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B4690E]">−₹{o.commissionAmount.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#1E5631]">
                        ₹{(o.subtotal - o.commissionAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-[#56635A]">{o.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSection === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#18221B]">Revenue by Product (₹)</h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productSalesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3E6DF" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#56635A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#56635A' }} />
                  <Tooltip />
                  <Bar dataKey="revenue" name="Revenue ₹" fill="#1E5631" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-[#18221B]">Financial Summary</h3>
            <div className="divide-y divide-[#E3E6DF] text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-[#56635A]">Total orders received</span>
                <span className="font-mono tabular-nums">{farmerOrders.length}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#56635A]">Delivered orders</span>
                <span className="font-mono tabular-nums">{revenueStats.delivered}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#56635A]">Gross revenue</span>
                <span className="font-mono tabular-nums">₹{revenueStats.gross.toLocaleString('en-IN')}</span>
              </div>
              <div className="py-2.5 flex justify-between font-semibold text-[#18221B]">
                <span>Net payout</span>
                <span className="font-mono tabular-nums">₹{revenueStats.net.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'profile' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPfMsg('');
            setPfErr('');
            const locError = validateIndiaLocation(pfLoc, false);
            if (locError) {
              setPfErr(locError);
              return;
            }
            const publicSummary =
              formatPublicLocation({
                village: pfLoc.village,
                district: pfLoc.district,
                state: pfLoc.state,
              }) || pfLoc.district;
            try {
              await updateFarmProfileDetails(activeFarm.id, {
                ownerId: activeFarm.ownerId === currentUserId ? currentUserId : undefined,
                farmName: pfName,
                farmerName: pfFarmer,
                country: 'India',
                state: pfLoc.state,
                stateCode: pfLoc.stateCode,
                district: pfLoc.district,
                districtCode: pfLoc.districtCode,
                taluk: pfLoc.taluk.trim(),
                village: pfLoc.village.trim(),
                farmAddress: (pfLoc.farmAddress || '').trim(),
                pinCode: pfLoc.pinCode.trim(),
                latitude: pfLoc.latitude ?? null,
                longitude: pfLoc.longitude ?? null,
                serviceablePinCodes: pfLoc.serviceablePinCodes || '',
                location: publicSummary,
                specialty: pfSpecialty,
                bio: pfBio,
                acres: pfAcres,
              });
              setPfMsg('Farm profile and India location updated.');
            } catch (err) {
              setPfErr(err instanceof Error ? err.message : 'Unable to update farm profile.');
            }
          }}
          className="bg-white border border-[#E3E6DF] rounded-xl p-6 sm:p-8 max-w-3xl space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Farm name</span>
              <input
                required
                value={pfName}
                onChange={(e) => setPfName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Farmer name</span>
              <input
                required
                value={pfFarmer}
                onChange={(e) => setPfFarmer(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Specialty</span>
              <input
                required
                value={pfSpecialty}
                onChange={(e) => setPfSpecialty(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Acres</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={pfAcres}
                onChange={(e) => setPfAcres(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-[#E3E6DF] space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#56635A]">
              Farm Location (India)
            </h3>
            <IndiaLocationPicker
              locations={indiaLocations}
              value={pfLoc}
              onChange={setPfLoc}
              showAddress={activeFarm.ownerId === currentUserId}
              showCoordinates
              showServiceablePins
              required
            />
          </div>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Farm bio</span>
            <textarea
              rows={3}
              value={pfBio}
              onChange={(e) => setPfBio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
            />
          </label>
          {pfErr && (
            <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
              {pfErr}
            </p>
          )}
          {pfMsg && (
            <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-3 py-2">
              {pfMsg}
            </p>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
          >
            Save farm profile
          </button>
        </form>
      )}
    </div>
  );
};
