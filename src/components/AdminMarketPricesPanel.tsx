import React, { useState } from 'react';
import { Pencil, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import { FOOD_CATEGORIES } from '../data/foodCategories';
import {
  adminBulkSyncMarketPrices,
  adminDeleteMarketPrice,
  adminSaveMarketPrice,
} from '../services/firestoreService';
import type { MarketPriceRecord } from '../types';
import { formatMarketDate } from '../utils/marketPricing';

interface AdminMarketPricesPanelProps {
  currentUserId: string;
  marketPrices: MarketPriceRecord[];
}

const SOURCE_OPTIONS = [
  'AGMARKNET (data.gov.in)',
  'e-NAM (enam.gov.in)',
  'Local Mandi (Admin Verified)',
];

const UNIT_OPTIONS = ['kg', 'gram', 'litre', 'packet', 'piece', 'quintal'];

export const AdminMarketPricesPanel: React.FC<AdminMarketPricesPanelProps> = ({
  currentUserId,
  marketPrices,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [commodityName, setCommodityName] = useState('');
  const [categorySlug, setCategorySlug] = useState('vegetables');
  const [unit, setUnit] = useState('kg');
  const [marketPrice, setMarketPrice] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [source, setSource] = useState('AGMARKNET (data.gov.in)');
  const [marketName, setMarketName] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [districtName, setDistrictName] = useState('');
  const [updatedDate, setUpdatedDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setCommodityName('');
    setCategorySlug('vegetables');
    setUnit('kg');
    setMarketPrice('');
    setMinPrice('');
    setMaxPrice('');
    setSource('AGMARKNET (data.gov.in)');
    setMarketName('');
    setStateName('Tamil Nadu');
    setDistrictName('');
    setUpdatedDate(new Date().toISOString().slice(0, 10));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    const numPrice = Number(marketPrice);
    if (commodityName.trim().length < 2) {
      setErrorMsg('Enter a valid commodity name (e.g., Tomato, Onion, Rice).');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setErrorMsg('Enter a valid market price greater than zero.');
      return;
    }

    setSaving(true);
    try {
      await adminSaveMarketPrice(
        {
          id: editingId || undefined,
          commodityName,
          categorySlug,
          unit,
          marketPrice: numPrice,
          minPrice: minPrice ? Number(minPrice) : undefined,
          maxPrice: maxPrice ? Number(maxPrice) : undefined,
          source,
          marketName,
          state: stateName,
          district: districtName,
          updatedDate,
        },
        currentUserId
      );
      setStatusMsg(`Saved reference market price for ${commodityName.trim()} (₹${numPrice}/${unit}).`);
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save market price.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAgmarknet = async () => {
    setSyncing(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const url = stateName.trim()
        ? `/api/market-prices?state=${encodeURIComponent(stateName.trim())}`
        : '/api/market-prices';
      const res = await fetch(url);
      const data = (await res.json()) as {
        liveAvailable?: boolean;
        records?: Array<{
          commodityName: string;
          marketName?: string;
          state?: string;
          district?: string;
          marketPrice: number;
          minPrice?: number;
          maxPrice?: number;
          unit: string;
          updatedDate: string;
          source: string;
        }>;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error || data.message || 'Unable to fetch AGMARKNET prices.');
        return;
      }

      if (!data.liveAvailable || !data.records || data.records.length === 0) {
        setStatusMsg(
          data.message ||
            'No live AGMARKNET feed available right now. Add or update verified mandi prices manually below.'
        );
        return;
      }

      const savedCount = await adminBulkSyncMarketPrices(
        data.records.map((r) => ({ ...r, categorySlug: 'vegetables' })),
        currentUserId
      );
      setStatusMsg(
        `Synced ${savedCount} verified reference prices from AGMARKNET (data.gov.in). Farmer selling prices remain unchanged.`
      );
    } catch {
      setErrorMsg('Network error while checking AGMARKNET feed. You can still update prices manually.');
    } finally {
      setSyncing(false);
    }
  };

  const startEdit = (rec: MarketPriceRecord) => {
    setEditingId(rec.id);
    setCommodityName(rec.commodityName);
    setCategorySlug(rec.categorySlug || 'vegetables');
    setUnit(rec.unit || 'kg');
    setMarketPrice(String(rec.marketPrice));
    setMinPrice(rec.minPrice ? String(rec.minPrice) : '');
    setMaxPrice(rec.maxPrice ? String(rec.maxPrice) : '');
    setSource(rec.source || 'AGMARKNET (data.gov.in)');
    setMarketName(rec.marketName || '');
    setStateName(rec.state || 'Tamil Nadu');
    setDistrictName(rec.district || '');
    setUpdatedDate(rec.updatedDate || new Date().toISOString().slice(0, 10));
    setStatusMsg('');
    setErrorMsg('');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold text-[#18221B] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#1E5631]" />
            Agricultural Market Reference Prices
          </h3>
          <p className="text-xs text-[#56635A] max-w-2xl">
            Reference prices from AGMARKNET / e-NAM or verified local mandis appear alongside farmer listings so shoppers can compare savings. Farmer selling prices are never overwritten.
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncAgmarknet}
          className="px-4 py-2 bg-[#1E5631] hover:bg-[#164225] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing AGMARKNET...' : 'Sync from AGMARKNET'}
        </button>
      </div>

      {statusMsg && (
        <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-4 py-2.5">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-4 py-2.5">
          {errorMsg}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#18221B]">
              {editingId ? 'Edit Reference Price' : 'Add / Update Market Price'}
            </h4>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#56635A] hover:underline cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Commodity / Product Name</span>
            <input
              required
              value={commodityName}
              onChange={(e) => setCommodityName(e.target.value)}
              placeholder="e.g., Tomato, Ponni Rice, Turmeric"
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Category</span>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white"
              >
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Unit</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Modal Price (₹)</span>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={marketPrice}
                onChange={(e) => setMarketPrice(e.target.value)}
                placeholder="40"
                className="w-full px-2.5 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Min (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Optional"
                className="w-full px-2.5 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Max (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Optional"
                className="w-full px-2.5 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Data Source</span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white"
            >
              {SOURCE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Mandi / Market Name</span>
              <input
                value={marketName}
                onChange={(e) => setMarketName(e.target.value)}
                placeholder="Koyambedu, Oddanchatram..."
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Price Date</span>
              <input
                type="date"
                value={updatedDate}
                onChange={(e) => setUpdatedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>State</span>
              <input
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Tamil Nadu"
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>District</span>
              <input
                value={districtName}
                onChange={(e) => setDistrictName(e.target.value)}
                placeholder="Chennai, Madurai..."
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : editingId ? 'Update Market Price' : 'Save Market Price'}
          </button>
        </form>

        <div className="lg:col-span-3 bg-white border border-[#E3E6DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E3E6DF] flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#18221B]">
              Active Reference Prices ({marketPrices.length})
            </h4>
            <span className="text-[11px] text-[#56635A]">Publicly visible as reference benchmarks</span>
          </div>
          {marketPrices.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#56635A] space-y-1">
              <p className="font-medium text-[#18221B]">No verified market prices recorded yet</p>
              <p>
                Click &ldquo;Sync from AGMARKNET&rdquo; (when DATA_GOV_API_KEY is configured) or enter verified mandi rates using the form.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F8F5] text-[#56635A] border-b border-[#E3E6DF]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Commodity</th>
                    <th className="py-2.5 px-4 font-medium">Market Price</th>
                    <th className="py-2.5 px-4 font-medium">Source &amp; Market</th>
                    <th className="py-2.5 px-4 font-medium">Updated</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E6DF]">
                  {marketPrices.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#18221B]">{rec.commodityName}</p>
                        <p className="text-[11px] text-[#56635A] capitalize">{rec.categorySlug}</p>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#1E5631] tabular-nums whitespace-nowrap">
                        ₹{rec.marketPrice.toLocaleString('en-IN')}/{rec.unit}
                      </td>
                      <td className="py-3 px-4 text-[#56635A]">
                        <p className="truncate max-w-[180px]">{rec.source}</p>
                        {(rec.marketName || rec.district || rec.state) && (
                          <p className="text-[11px] text-[#6B776F] truncate max-w-[180px]">
                            {[rec.marketName, rec.district, rec.state].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#56635A] whitespace-nowrap">
                        {formatMarketDate(rec.updatedDate)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => startEdit(rec)}
                          aria-label={`Edit ${rec.commodityName}`}
                          className="p-1.5 rounded hover:bg-[#EAF2EC] text-[#1E5631] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void adminDeleteMarketPrice(rec.id)}
                          aria-label={`Delete ${rec.commodityName}`}
                          className="p-1.5 rounded hover:bg-[#FEF3F2] text-[#B42318] cursor-pointer ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
