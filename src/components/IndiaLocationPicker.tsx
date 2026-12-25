import React, { useMemo, useState } from 'react';
import { ChevronDown, Crosshair, MapPin, Search, X } from 'lucide-react';
import {
  isValidPinCode,
  type IndiaDistrictView,
  type IndiaStateView,
  type IndiaTalukView,
  type MergedIndiaLocations,
} from '../data/indiaLocations';

export interface LocationValue {
  country: string;
  stateId: string;
  state: string;
  stateCode: string;
  districtId: string;
  district: string;
  districtCode: string;
  taluk: string;
  village: string;
  farmAddress?: string;
  pinCode: string;
  latitude?: number | null;
  longitude?: number | null;
  serviceablePinCodes?: string;
}

interface SearchableSelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface SearchableSelectProps {
  label: string;
  required?: boolean;
  disabled?: boolean;
  placeholder: string;
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
}

export const SearchableLocationSelect: React.FC<SearchableSelectProps> = ({
  label,
  required,
  disabled,
  placeholder,
  value,
  options,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.meta || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  return (
    <div className="relative space-y-1 text-xs font-medium text-[#18221B]">
      <span className="block">
        {label}
        {required && <span className="text-[#B42318] ml-0.5">*</span>}
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`w-full px-3 py-2 text-sm text-left border rounded-lg font-normal bg-white flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'opacity-55 cursor-not-allowed border-[#E3E6DF]'
            : 'border-[#E3E6DF] hover:border-[#1E5631] cursor-pointer'
        }`}
      >
        <span className={selectedOption ? 'text-[#18221B] truncate' : 'text-[#86928A] truncate'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-[#56635A] shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-[#E3E6DF] rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-[#E3E6DF] flex items-center gap-2 bg-[#F8F8F5]">
            <Search className="w-3.5 h-3.5 text-[#86928A] shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}...`}
              className="w-full text-xs bg-transparent outline-none font-normal text-[#18221B]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[#86928A] hover:text-[#18221B] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-[#F1F3EE]">
            {filtered.length === 0 ? (
              <p className="px-3 py-3 text-xs text-[#56635A] font-normal">No matching entries found.</p>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full px-3 py-2 text-left text-xs font-normal flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    opt.value === value
                      ? 'bg-[#EAF2EC] text-[#1E5631] font-medium'
                      : 'text-[#18221B] hover:bg-[#F8F8F5]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.meta && (
                    <span className="text-[10px] text-[#6A766E] shrink-0 uppercase">{opt.meta}</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface IndiaLocationPickerProps {
  locations: MergedIndiaLocations;
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  showAddress?: boolean;
  showCoordinates?: boolean;
  showServiceablePins?: boolean;
  required?: boolean;
}

export const IndiaLocationPicker: React.FC<IndiaLocationPickerProps> = ({
  locations,
  value,
  onChange,
  showAddress = true,
  showCoordinates = true,
  showServiceablePins = true,
  required = true,
}) => {
  const [gpsStatus, setGpsStatus] = useState('');
  const [manualTaluk, setManualTaluk] = useState(false);

  const activeStates: IndiaStateView[] = useMemo(
    () => locations.states.filter((s) => s.isActive),
    [locations.states]
  );

  const activeDistricts: IndiaDistrictView[] = useMemo(() => {
    if (!value.stateId) return [];
    return (locations.districtsByState.get(value.stateId) || []).filter((d) => d.isActive);
  }, [locations.districtsByState, value.stateId]);

  const activeTaluks: IndiaTalukView[] = useMemo(() => {
    if (!value.districtId) return [];
    return (locations.taluksByDistrict.get(value.districtId) || []).filter((t) => t.isActive);
  }, [locations.taluksByDistrict, value.districtId]);

  const hasTalukList = activeTaluks.length > 0;
  const pinInvalid = Boolean(value.pinCode.trim()) && !isValidPinCode(value.pinCode);

  const handleStateChange = (nextStateId: string) => {
    const st = locations.statesById.get(nextStateId);
    setManualTaluk(false);
    onChange({
      ...value,
      country: 'India',
      stateId: nextStateId,
      state: st?.stateName || '',
      stateCode: st?.stateCode || '',
      // Clear dependent District, Taluk, Village when parent State changes
      districtId: '',
      district: '',
      districtCode: '',
      taluk: '',
      village: '',
    });
  };

  const handleDistrictChange = (nextDistrictId: string) => {
    const dist = activeDistricts.find((d) => d.districtId === nextDistrictId);
    setManualTaluk(false);
    onChange({
      ...value,
      districtId: nextDistrictId,
      district: dist?.districtName || '',
      districtCode: dist?.districtCode || '',
      // Clear dependent Taluk & Village when parent District changes
      taluk: '',
      village: '',
    });
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is unavailable in this browser.');
      return;
    }
    setGpsStatus('Capturing farm coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100000) / 100000;
        const lng = Math.round(pos.coords.longitude * 100000) / 100000;
        onChange({ ...value, latitude: lat, longitude: lng });
        setGpsStatus(`Captured (${lat}, ${lng})`);
      },
      () => {
        setGpsStatus('Location permission denied. You may enter coordinates manually.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1 text-xs font-medium text-[#18221B]">
          <span>Country</span>
          <input
            type="text"
            value="India"
            readOnly
            className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-[#F8F8F5] text-[#56635A] font-normal"
          />
        </label>

        <SearchableLocationSelect
          label="State / Union Territory"
          required={required}
          placeholder="Select State or UT..."
          value={value.stateId}
          options={activeStates.map((s) => ({
            value: s.stateId,
            label: s.stateName,
            meta: s.type === 'UNION_TERRITORY' ? 'UT' : s.stateCode,
          }))}
          onChange={handleStateChange}
        />

        <SearchableLocationSelect
          label="District"
          required={required}
          disabled={!value.stateId}
          placeholder={value.stateId ? 'Select District...' : 'Select State first'}
          value={value.districtId}
          options={activeDistricts.map((d) => ({
            value: d.districtId,
            label: d.districtName,
            meta: d.districtCode,
          }))}
          onChange={handleDistrictChange}
        />

        {hasTalukList && !manualTaluk ? (
          <div className="space-y-1 text-xs font-medium text-[#18221B]">
            <SearchableLocationSelect
              label="Taluk / Tehsil / Mandal"
              required={required}
              disabled={!value.districtId}
              placeholder="Select Taluk / Mandal..."
              value={value.taluk}
              options={[
                ...activeTaluks.map((t) => ({ value: t.talukName, label: t.talukName })),
                { value: '__manual__', label: 'Other (type manually)' },
              ]}
              onChange={(picked) => {
                if (picked === '__manual__') {
                  setManualTaluk(true);
                  onChange({ ...value, taluk: '', village: '' });
                } else {
                  onChange({ ...value, taluk: picked, village: '' });
                }
              }}
            />
          </div>
        ) : (
          <label className="space-y-1 text-xs font-medium text-[#18221B]">
            <span className="flex items-center justify-between gap-2">
              <span>
                Taluk / Tehsil / Mandal
                {required && <span className="text-[#B42318] ml-0.5">*</span>}
              </span>
              {hasTalukList && (
                <button
                  type="button"
                  onClick={() => setManualTaluk(false)}
                  className="text-[10px] font-medium text-[#1E5631] hover:underline cursor-pointer"
                >
                  Choose from list
                </button>
              )}
            </span>
            <input
              required={required}
              disabled={!value.districtId}
              value={value.taluk}
              onChange={(e) => onChange({ ...value, taluk: e.target.value })}
              placeholder={value.districtId ? 'Enter Taluk / Tehsil / Mandal' : 'Select District first'}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal disabled:bg-[#F8F8F5]"
            />
          </label>
        )}

        <label className="space-y-1 text-xs font-medium text-[#18221B]">
          <span>
            Village / Town
            {required && <span className="text-[#B42318] ml-0.5">*</span>}
          </span>
          <input
            required={required}
            value={value.village}
            onChange={(e) => onChange({ ...value, village: e.target.value })}
            placeholder="e.g., Swamimalai, Maddur..."
            className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-[#18221B]">
          <span>
            PIN Code (6 digits)
            {required && <span className="text-[#B42318] ml-0.5">*</span>}
          </span>
          <input
            required={required}
            inputMode="numeric"
            maxLength={6}
            value={value.pinCode}
            onChange={(e) =>
              onChange({ ...value, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })
            }
            placeholder="e.g., 612001"
            className={`w-full px-3 py-2 text-sm border rounded-lg font-mono font-normal ${
              pinInvalid ? 'border-[#B42318] bg-[#FEF3F2]' : 'border-[#E3E6DF]'
            }`}
          />
          {pinInvalid && (
            <span className="text-[11px] text-[#B42318] font-normal block">
              Enter a valid 6-digit Indian PIN code (cannot start with 0).
            </span>
          )}
        </label>
      </div>

      {showAddress && (
        <label className="block space-y-1 text-xs font-medium text-[#18221B]">
          <span>
            Full Farm Address (Private — never shown publicly)
            {required && <span className="text-[#B42318] ml-0.5">*</span>}
          </span>
          <textarea
            required={required}
            rows={2}
            value={value.farmAddress || ''}
            onChange={(e) => onChange({ ...value, farmAddress: e.target.value })}
            placeholder="Survey no., street / road, landmark (kept private for verification & logistics)"
            className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
          />
        </label>
      )}

      {showServiceablePins && (
        <label className="block space-y-1 text-xs font-medium text-[#18221B]">
          <span>Serviceable delivery PIN codes (optional, comma-separated)</span>
          <input
            type="text"
            value={value.serviceablePinCodes || ''}
            onChange={(e) => onChange({ ...value, serviceablePinCodes: e.target.value })}
            placeholder="e.g., 612001, 612002, 600001 (leave blank for pan-India shipping)"
            className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono font-normal"
          />
        </label>
      )}

      {showCoordinates && (
        <div className="rounded-xl border border-[#E3E6DF] bg-[#F8F8F5] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#18221B] inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#1E5631]" />
              Optional GPS / Map Location (for nearby farmer discovery)
            </span>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-[#E3E6DF] text-[#1E5631] rounded-md hover:bg-[#EAF2EC] cursor-pointer"
            >
              <Crosshair className="w-3 h-3" /> Use current GPS
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="0.00001"
              min={-90}
              max={90}
              value={value.latitude ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  latitude: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="Latitude (e.g., 10.7867)"
              className="w-full px-3 py-1.5 text-xs bg-white border border-[#E3E6DF] rounded-lg font-mono"
            />
            <input
              type="number"
              step="0.00001"
              min={-180}
              max={180}
              value={value.longitude ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  longitude: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="Longitude (e.g., 79.1378)"
              className="w-full px-3 py-1.5 text-xs bg-white border border-[#E3E6DF] rounded-lg font-mono"
            />
          </div>
          {gpsStatus && <p className="text-[11px] text-[#56635A]">{gpsStatus}</p>}
        </div>
      )}
    </div>
  );
};
