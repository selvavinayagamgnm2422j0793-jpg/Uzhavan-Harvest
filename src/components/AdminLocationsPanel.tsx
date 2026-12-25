import React, { useMemo, useState } from 'react';
import { ExternalLink, MapPin, Plus, Search, ShieldCheck } from 'lucide-react';
import {
  LOCATION_DB_SOURCE,
  LOCATION_DB_UPDATED,
  LOCATION_DB_VERSION,
  makeDistrictCode,
  type IndiaDistrictView,
  type IndiaStateView,
  type MergedIndiaLocations,
} from '../data/indiaLocations';
import {
  adminSaveDistrictRecord,
  adminSaveLocationMeta,
  adminSaveStateRecord,
  adminSaveTalukRecord,
} from '../services/firestoreService';
import type { LocationDbMeta } from '../types';

interface AdminLocationsPanelProps {
  currentUserId: string;
  indiaLocations: MergedIndiaLocations;
  locationMeta: LocationDbMeta | null;
}

export const AdminLocationsPanel: React.FC<AdminLocationsPanelProps> = ({
  currentUserId,
  indiaLocations,
  locationMeta,
}) => {
  const [stateSearch, setStateSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'STATE' | 'UNION_TERRITORY'>('ALL');
  const [selectedStateId, setSelectedStateId] = useState<string>('tamil-nadu');
  const [districtSearch, setDistrictSearch] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');

  const [newDistrictName, setNewDistrictName] = useState('');
  const [newDistrictCode, setNewDistrictCode] = useState('');
  const [newTalukName, setNewTalukName] = useState('');

  const [metaVersion, setMetaVersion] = useState(locationMeta?.version || LOCATION_DB_VERSION);
  const [metaSource, setMetaSource] = useState(locationMeta?.sourceUrl || LOCATION_DB_SOURCE);
  const [metaUpdated, setMetaUpdated] = useState(locationMeta?.lastUpdated || LOCATION_DB_UPDATED);
  const [metaNotes, setMetaNotes] = useState(locationMeta?.notes || '');

  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const stats = useMemo(() => {
    const stateCount = indiaLocations.states.filter((s) => s.type === 'STATE').length;
    const utCount = indiaLocations.states.filter((s) => s.type === 'UNION_TERRITORY').length;
    const activeDistricts = indiaLocations.districts.filter((d) => d.isActive).length;
    return {
      stateCount,
      utCount,
      districtCount: indiaLocations.districts.length,
      activeDistricts,
      talukCount: indiaLocations.taluks.length,
    };
  }, [indiaLocations]);

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    return indiaLocations.states.filter((s) => {
      if (typeFilter !== 'ALL' && s.type !== typeFilter) return false;
      if (!q) return true;
      return (
        s.stateName.toLowerCase().includes(q) ||
        s.stateCode.toLowerCase().includes(q)
      );
    });
  }, [indiaLocations.states, stateSearch, typeFilter]);

  const selectedState: IndiaStateView | undefined =
    indiaLocations.statesById.get(selectedStateId) || filteredStates[0];

  const stateDistricts = useMemo(() => {
    if (!selectedState) return [];
    const list = indiaLocations.districtsByState.get(selectedState.stateId) || [];
    const q = districtSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.districtName.toLowerCase().includes(q) ||
        d.districtCode.toLowerCase().includes(q)
    );
  }, [indiaLocations.districtsByState, selectedState, districtSearch]);

  const selectedDistrict: IndiaDistrictView | undefined =
    stateDistricts.find((d) => d.districtId === selectedDistrictId) || stateDistricts[0];

  const districtTaluks = useMemo(() => {
    if (!selectedDistrict) return [];
    return indiaLocations.taluksByDistrict.get(selectedDistrict.districtId) || [];
  }, [indiaLocations.taluksByDistrict, selectedDistrict]);

  const handleToggleState = async (s: IndiaStateView) => {
    setBusyKey(`state:${s.stateId}`);
    setNotice('');
    setError('');
    try {
      await adminSaveStateRecord({
        stateId: s.stateId,
        stateName: s.stateName,
        stateCode: s.stateCode,
        type: s.type,
        isActive: !s.isActive,
      });
      setNotice(`${s.stateName} marked ${!s.isActive ? 'active' : 'inactive'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update state status.');
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleDistrict = async (d: IndiaDistrictView) => {
    setBusyKey(`dist:${d.districtId}`);
    setNotice('');
    setError('');
    try {
      await adminSaveDistrictRecord({
        districtId: d.districtId,
        districtName: d.districtName,
        stateId: d.stateId,
        districtCode: d.districtCode,
        isActive: !d.isActive,
      });
      setNotice(`${d.districtName} marked ${!d.isActive ? 'active' : 'inactive'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update district status.');
    } finally {
      setBusyKey('');
    }
  };

  const handleAddDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedState || newDistrictName.trim().length < 2) return;
    const existingList = indiaLocations.districtsByState.get(selectedState.stateId) || [];
    const normalized = newDistrictName.trim().toLowerCase();
    if (existingList.some((d) => d.districtName.toLowerCase() === normalized)) {
      setError(`District "${newDistrictName.trim()}" already exists under ${selectedState.stateName}.`);
      return;
    }
    setBusyKey('add-district');
    setNotice('');
    setError('');
    try {
      const code =
        newDistrictCode.trim() ||
        makeDistrictCode(selectedState.stateCode, newDistrictName.trim(), existingList.length);
      const saved = await adminSaveDistrictRecord({
        districtName: newDistrictName.trim(),
        stateId: selectedState.stateId,
        districtCode: code,
        isActive: true,
      });
      setNewDistrictName('');
      setNewDistrictCode('');
      setSelectedDistrictId(saved.districtId);
      setNotice(`Added official district "${saved.districtName}" under ${selectedState.stateName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add district.');
    } finally {
      setBusyKey('');
    }
  };

  const handleAddTaluk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDistrict || newTalukName.trim().length < 2) return;
    const normalized = newTalukName.trim().toLowerCase();
    if (districtTaluks.some((t) => t.talukName.toLowerCase() === normalized)) {
      setError(`Taluk "${newTalukName.trim()}" already exists under ${selectedDistrict.districtName}.`);
      return;
    }
    setBusyKey('add-taluk');
    setNotice('');
    setError('');
    try {
      const saved = await adminSaveTalukRecord({
        talukName: newTalukName.trim(),
        districtId: selectedDistrict.districtId,
        isActive: true,
      });
      setNewTalukName('');
      setNotice(`Added taluk "${saved.talukName}" under ${selectedDistrict.districtName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add taluk.');
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleTaluk = async (talukId: string, talukName: string, isActive: boolean) => {
    if (!selectedDistrict) return;
    setBusyKey(`taluk:${talukId}`);
    setNotice('');
    setError('');
    try {
      await adminSaveTalukRecord({
        talukId,
        talukName,
        districtId: selectedDistrict.districtId,
        isActive: !isActive,
      });
      setNotice(`${talukName} marked ${!isActive ? 'active' : 'inactive'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update taluk.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('meta');
    setNotice('');
    setError('');
    try {
      await adminSaveLocationMeta(
        {
          version: metaVersion,
          sourceUrl: metaSource,
          lastUpdated: metaUpdated,
          notes: metaNotes,
        },
        currentUserId
      );
      setNotice('Location database version metadata updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save metadata.');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Indian States', value: stats.stateCount },
          { label: 'Union Territories', value: stats.utCount },
          { label: 'Official Districts', value: `${stats.activeDistricts} / ${stats.districtCount}` },
          { label: 'Catalog Taluks / Mandals', value: stats.talukCount },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#56635A]">{kpi.label}</p>
            <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E5631]">
        <div className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Authoritative IGOD/LGD baseline <strong>v{locationMeta?.version || LOCATION_DB_VERSION}</strong> (updated{' '}
            {locationMeta?.lastUpdated || LOCATION_DB_UPDATED}). Only admins can modify master location records.
          </span>
        </div>
        <a
          href={locationMeta?.sourceUrl || LOCATION_DB_SOURCE}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold hover:underline"
        >
          igod.gov.in/districts <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {notice && (
        <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-4 py-2">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-4 py-2">
          {error}
        </p>
      )}

      {/* Three-column master browser: States/UTs -> Districts -> Taluks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Column 1: States & UTs */}
        <div className="lg:col-span-4 bg-white border border-[#E3E6DF] rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-[#E3E6DF] space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18221B]">States & Union Territories</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={stateSearch}
                onChange={(e) => setStateSearch(e.target.value)}
                placeholder="Search state or code..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg"
              />
            </div>
            <div className="flex gap-1 text-[11px] font-medium">
              {([
                { id: 'ALL', label: `All (${indiaLocations.states.length})` },
                { id: 'STATE', label: `States (${stats.stateCount})` },
                { id: 'UNION_TERRITORY', label: `UTs (${stats.utCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    typeFilter === tab.id ? 'bg-[#1E5631] text-white' : 'bg-[#F1F3EE] text-[#56635A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-[#F1F3EE] max-h-[460px] overflow-y-auto">
            {filteredStates.map((s) => {
              const isSelected = selectedState?.stateId === s.stateId;
              const dCount = (indiaLocations.districtsByState.get(s.stateId) || []).length;
              return (
                <div
                  key={s.stateId}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                    isSelected ? 'bg-[#EAF2EC]' : 'hover:bg-[#F8F8F5]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStateId(s.stateId);
                      setSelectedDistrictId('');
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className={`font-medium truncate ${isSelected ? 'text-[#1E5631]' : 'text-[#18221B]'}`}>
                      {s.stateName}
                    </p>
                    <p className="text-[10px] text-[#6A766E]">
                      {s.stateCode} · {s.type === 'UNION_TERRITORY' ? 'UT' : 'State'} · {dCount} districts
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `state:${s.stateId}`}
                    onClick={() => void handleToggleState(s)}
                    className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer shrink-0 ${
                      s.isActive
                        ? 'bg-white border-[#C6DBC9] text-[#1E5631]'
                        : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                    }`}
                  >
                    {s.isActive ? 'Active' : 'Inactive'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Districts */}
        <div className="lg:col-span-4 bg-white border border-[#E3E6DF] rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-[#E3E6DF] space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18221B] truncate">
              Districts · {selectedState?.stateName || 'Select state'}
            </h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={districtSearch}
                onChange={(e) => setDistrictSearch(e.target.value)}
                placeholder="Filter districts..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg"
              />
            </div>
            <form onSubmit={handleAddDistrict} className="flex gap-1.5">
              <input
                value={newDistrictName}
                onChange={(e) => setNewDistrictName(e.target.value)}
                placeholder="New district name"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#E3E6DF] rounded-md"
              />
              <input
                value={newDistrictCode}
                onChange={(e) => setNewDistrictCode(e.target.value)}
                placeholder="Code"
                className="w-16 px-2 py-1.5 text-xs font-mono border border-[#E3E6DF] rounded-md uppercase"
              />
              <button
                type="submit"
                disabled={busyKey === 'add-district' || !selectedState}
                aria-label="Add district"
                className="px-2.5 py-1.5 bg-[#1E5631] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
          <div className="divide-y divide-[#F1F3EE] max-h-[420px] overflow-y-auto">
            {stateDistricts.length === 0 ? (
              <p className="p-6 text-xs text-[#56635A] text-center">No districts found.</p>
            ) : (
              stateDistricts.map((d) => {
                const isSelected = selectedDistrict?.districtId === d.districtId;
                const tCount = (indiaLocations.taluksByDistrict.get(d.districtId) || []).length;
                return (
                  <div
                    key={d.districtId}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                      isSelected ? 'bg-[#EAF2EC]' : 'hover:bg-[#F8F8F5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDistrictId(d.districtId)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className={`font-medium truncate ${isSelected ? 'text-[#1E5631]' : 'text-[#18221B]'}`}>
                        {d.districtName}
                      </p>
                      <p className="text-[10px] font-mono text-[#6A766E]">
                        {d.districtCode}{tCount > 0 ? ` · ${tCount} taluks` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `dist:${d.districtId}`}
                      onClick={() => void handleToggleDistrict(d)}
                      className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer shrink-0 ${
                        d.isActive
                          ? 'bg-white border-[#C6DBC9] text-[#1E5631]'
                          : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                      }`}
                    >
                      {d.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 3: Taluks / Tehsils / Mandals */}
        <div className="lg:col-span-4 bg-white border border-[#E3E6DF] rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-[#E3E6DF] space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18221B] truncate">
              Taluks / Mandals · {selectedDistrict?.districtName || 'Select district'}
            </h3>
            <p className="text-[11px] text-[#56635A]">
              Official sub-districts appear as searchable dropdowns during farmer registration.
            </p>
            <form onSubmit={handleAddTaluk} className="flex gap-1.5">
              <input
                value={newTalukName}
                onChange={(e) => setNewTalukName(e.target.value)}
                placeholder="Add Taluk / Tehsil / Mandal"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#E3E6DF] rounded-md"
              />
              <button
                type="submit"
                disabled={busyKey === 'add-taluk' || !selectedDistrict}
                aria-label="Add taluk"
                className="px-2.5 py-1.5 bg-[#1E5631] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
          <div className="divide-y divide-[#F1F3EE] max-h-[420px] overflow-y-auto">
            {districtTaluks.length === 0 ? (
              <div className="p-6 text-center space-y-1.5">
                <MapPin className="w-5 h-5 text-[#86928A] mx-auto" />
                <p className="text-xs text-[#56635A]">
                  No preloaded taluks for this district yet. Farmers can enter manually, or you can add official taluks above.
                </p>
              </div>
            ) : (
              districtTaluks.map((t) => (
                <div key={t.talukId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#18221B] truncate">{t.talukName}</span>
                  <button
                    type="button"
                    disabled={busyKey === `taluk:${t.talukId}`}
                    onClick={() => void handleToggleTaluk(t.talukId, t.talukName, t.isActive)}
                    className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer shrink-0 ${
                      t.isActive
                        ? 'bg-white border-[#C6DBC9] text-[#1E5631]'
                        : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                    }`}
                  >
                    {t.isActive ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Location Database Version Metadata */}
      <form onSubmit={handleSaveMeta} className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#18221B]">Location Database Metadata</h3>
          <p className="text-xs text-[#56635A]">
            Record official IGOD/LGD version info whenever new districts are reorganized or added.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="space-y-1 text-xs font-medium text-[#18221B]">
            <span>Dataset Version</span>
            <input
              required
              value={metaVersion}
              onChange={(e) => setMetaVersion(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#18221B]">
            <span>Last Updated Date</span>
            <input
              type="date"
              required
              value={metaUpdated}
              onChange={(e) => setMetaUpdated(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-[#18221B]">
            <span>Authoritative Source URL</span>
            <input
              type="url"
              required
              value={metaSource}
              onChange={(e) => setMetaSource(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
            />
          </label>
        </div>
        <label className="block space-y-1 text-xs font-medium text-[#18221B]">
          <span>Update Notes (optional)</span>
          <input
            value={metaNotes}
            onChange={(e) => setMetaNotes(e.target.value)}
            placeholder="e.g., Added newly notified districts per state gazette"
            className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={busyKey === 'meta'}
          className="px-4 py-2 bg-[#1E5631] text-white text-xs font-medium rounded-lg hover:bg-[#164225] cursor-pointer disabled:opacity-60"
        >
          {busyKey === 'meta' ? 'Saving...' : 'Save metadata'}
        </button>
      </form>
    </div>
  );
};
