import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminReviewCustomerProduct,
  deleteCustomerProduct,
} from '../services/customerProductService';
import type { ApprovalStatus, CustomerProduct } from '../types';
import { SmartImage } from './SmartImage';

interface AdminCustomerProductsPanelProps {
  currentUserId: string;
  customerProducts: CustomerProduct[];
}

const renderBadge = (status: ApprovalStatus) => {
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

export const AdminCustomerProductsPanel: React.FC<AdminCustomerProductsPanelProps> = ({
  currentUserId,
  customerProducts,
}) => {
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [search, setSearch] = useState('');
  const [inspectProduct, setInspectProduct] = useState<CustomerProduct | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [rejectTarget, setRejectTarget] = useState<CustomerProduct | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const counts = useMemo(
    () => ({
      PENDING: customerProducts.filter((p) => p.approvalStatus === 'PENDING').length,
      APPROVED: customerProducts.filter((p) => p.approvalStatus === 'APPROVED').length,
      REJECTED: customerProducts.filter((p) => p.approvalStatus === 'REJECTED').length,
      ALL: customerProducts.length,
    }),
    [customerProducts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customerProducts.filter((p) => {
      if (filter !== 'ALL' && p.approvalStatus !== filter) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.contactNumber.includes(q)
      );
    });
  }, [customerProducts, filter, search]);

  const formatDate = (ts: unknown) => {
    if (!ts) return 'Just now';
    const maybe = ts as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().toLocaleString('en-IN');
    if (typeof maybe.seconds === 'number') return new Date(maybe.seconds * 1000).toLocaleString('en-IN');
    if (typeof ts === 'string') {
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('en-IN');
    }
    return 'Recent';
  };

  const handleDecision = async (product: CustomerProduct, decision: ApprovalStatus) => {
    setBusy(true);
    setErrorMsg('');
    setActionMsg('');
    try {
      await adminReviewCustomerProduct({
        product,
        adminId: currentUserId,
        decision,
      });
      setActionMsg(
        decision === 'APPROVED'
          ? `"${product.productName}" approved and published to the marketplace.`
          : `"${product.productName}" moved back to Pending Approval.`
      );
      if (inspectProduct?.productId === product.productId) {
        setInspectProduct(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update approval status.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      setErrorMsg('Please enter a clear rejection reason (at least 3 characters).');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setActionMsg('');
    try {
      await adminReviewCustomerProduct({
        product: rejectTarget,
        adminId: currentUserId,
        decision: 'REJECTED',
        rejectionReason: rejectReason.trim(),
      });
      setActionMsg(`"${rejectTarget.productName}" was rejected and the customer was notified.`);
      if (inspectProduct?.productId === rejectTarget.productId) {
        setInspectProduct(null);
      }
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reject product.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (productId: string) => {
    setBusy(true);
    setErrorMsg('');
    setActionMsg('');
    try {
      await deleteCustomerProduct(productId);
      setActionMsg('Customer product listing deleted.');
      setConfirmDeleteId(null);
      if (inspectProduct?.productId === productId) {
        setInspectProduct(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete listing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Pending Review', value: counts.PENDING },
          { label: 'Approved Listings', value: counts.APPROVED },
          { label: 'Rejected', value: counts.REJECTED },
          { label: 'Total Submissions', value: counts.ALL },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#56635A]">{kpi.label}</p>
            <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {actionMsg && (
        <div className="rounded-lg bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-2.5 text-xs text-[#1E5631] flex items-center justify-between gap-2">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg bg-[#FEF2F2] border border-[#F5C6C6] px-4 py-2.5 text-xs text-[#B42318]">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                filter === tab
                  ? 'bg-[#1E5631] border-[#1E5631] text-white'
                  : 'bg-white border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
              }`}
            >
              {tab === 'PENDING'
                ? `Pending (${counts.PENDING})`
                : tab === 'APPROVED'
                ? `Approved (${counts.APPROVED})`
                : tab === 'REJECTED'
                ? `Rejected (${counts.REJECTED})`
                : `All (${counts.ALL})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, owner, location..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E3E6DF] rounded-lg focus:outline-none focus:border-[#1E5631]"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#56635A]">
            No customer-submitted products in this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F8F5] border-b border-[#E3E6DF] text-[#56635A]">
                <tr>
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Owner & Contact</th>
                  <th className="py-3 px-4 font-medium">Price / Qty</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Submitted</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {filtered.map((item) => (
                  <tr key={item.productId} className="hover:bg-[#F8F8F5]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                          <SmartImage
                            src={item.images?.[0] || ''}
                            alt={item.productName}
                            fallbackLabel={item.productName}
                            productTitle={item.productName}
                            category={item.category}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#18221B] truncate max-w-[180px]">
                            {item.productName}
                          </p>
                          <p className="text-[11px] text-[#56635A]">{item.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#18221B]">{item.customerName}</p>
                      <p className="font-mono text-[11px] text-[#56635A]">{item.contactNumber}</p>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <p className="font-semibold text-[#18221B]">
                        ₹{item.expectedPrice.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-[#56635A]">
                        {item.quantity} {item.unit}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#56635A] max-w-[180px] truncate">
                      {item.location}
                    </td>
                    <td className="py-3 px-4 text-[#56635A] whitespace-nowrap">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {renderBadge(item.approvalStatus)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectProduct(item);
                            setActiveImageIdx(0);
                          }}
                          className="p-1.5 rounded-md border border-[#E3E6DF] text-[#18221B] hover:border-[#1E5631] hover:text-[#1E5631] cursor-pointer"
                          title="Inspect product"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {item.approvalStatus !== 'APPROVED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDecision(item, 'APPROVED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1E5631] text-white font-medium hover:bg-[#164225] cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                        )}

                        {item.approvalStatus !== 'REJECTED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRejectTarget(item);
                              setRejectReason('');
                              setErrorMsg('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#F5C6C6] text-[#B42318] font-medium hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        )}

                        {item.approvalStatus === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDecision(item, 'PENDING')}
                            className="p-1.5 rounded-md border border-[#F5D693] text-[#7D4B06] hover:bg-[#FEF6E6] cursor-pointer"
                            title="Move back to Pending"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {confirmDeleteId === item.productId ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(item.productId)}
                            className="px-2 py-1 rounded-md bg-[#B42318] text-white font-medium cursor-pointer"
                          >
                            Delete?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.productId)}
                            className="p-1.5 rounded-md border border-[#E3E6DF] text-[#56635A] hover:text-[#B42318] hover:border-[#F5C6C6] cursor-pointer"
                            title="Delete listing"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Modal */}
      {inspectProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInspectProduct(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E3E6DF] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-[#E3E6DF]">
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-display text-xl font-semibold text-[#18221B] truncate">
                  {inspectProduct.productName}
                </h3>
                <div className="flex items-center gap-2 text-xs text-[#56635A]">
                  <span>{inspectProduct.category}</span>
                  <span>·</span>
                  {renderBadge(inspectProduct.approvalStatus)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                className="p-1.5 rounded-lg hover:bg-[#F8F8F5] cursor-pointer"
              >
                <X className="w-5 h-5 text-[#56635A]" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Image Gallery */}
              {inspectProduct.images && inspectProduct.images.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF]">
                    <SmartImage
                      src={inspectProduct.images[activeImageIdx] || inspectProduct.images[0]}
                      alt={inspectProduct.productName}
                      productTitle={inspectProduct.productName}
                      category={inspectProduct.category}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {inspectProduct.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {inspectProduct.images.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`w-16 h-16 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                            activeImageIdx === i ? 'border-[#1E5631] ring-2 ring-[#1E5631]/30' : 'border-[#E3E6DF]'
                          }`}
                        >
                          <SmartImage src={img} alt={`Thumb ${i + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-[#F8F8F5] border border-[#E3E6DF] p-6 text-center text-xs text-[#56635A]">
                  No images uploaded for this listing.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#F8F8F5] rounded-xl p-4 space-y-1">
                  <p className="text-[#56635A]">Expected Price & Quantity</p>
                  <p className="font-mono text-lg font-semibold text-[#18221B]">
                    ₹{inspectProduct.expectedPrice.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[#56635A]">
                    Available: {inspectProduct.quantity} {inspectProduct.unit}
                  </p>
                </div>
                <div className="bg-[#F8F8F5] rounded-xl p-4 space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 font-medium text-[#18221B]">
                    <User className="w-3.5 h-3.5 text-[#1E5631]" /> {inspectProduct.customerName}
                  </p>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[#56635A] block">
                    <Phone className="w-3.5 h-3.5 text-[#1E5631]" /> {inspectProduct.contactNumber}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[#56635A]">
                    <MapPin className="w-3.5 h-3.5 text-[#1E5631] shrink-0" />
                    {inspectProduct.location}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#18221B]">Product Description</p>
                <p className="text-sm text-[#56635A] whitespace-pre-line">
                  {inspectProduct.description}
                </p>
              </div>

              {inspectProduct.rejectionReason && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#F5C6C6] px-3 py-2 text-xs text-[#B42318]">
                  <strong>Rejection reason:</strong> {inspectProduct.rejectionReason}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E3E6DF]">
                <span className="text-[11px] text-[#56635A]">
                  Submitted {formatDate(inspectProduct.createdAt)}
                </span>
                <div className="flex items-center gap-2">
                  {inspectProduct.approvalStatus !== 'REJECTED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectTarget(inspectProduct);
                        setRejectReason('');
                      }}
                      className="px-4 py-2 text-xs font-medium border border-[#F5C6C6] text-[#B42318] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      Reject
                    </button>
                  )}
                  {inspectProduct.approvalStatus !== 'APPROVED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecision(inspectProduct, 'APPROVED')}
                      className="px-4 py-2 text-xs font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] cursor-pointer"
                    >
                      Approve & Publish
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <form
            onSubmit={handleConfirmReject}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-[#E3E6DF] max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-[#18221B]">
                Reject Customer Listing
              </h3>
              <p className="text-xs text-[#56635A]">
                Provide a reason for rejecting <strong>{rejectTarget.productName}</strong>. This note is shown to the customer so they can revise and resubmit.
              </p>
            </div>
            <textarea
              required
              rows={3}
              minLength={3}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Photos are blurry, please upload clear daylight images..."
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg resize-none focus:outline-none focus:border-[#B42318]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 text-xs font-medium border border-[#E3E6DF] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-medium bg-[#B42318] text-white rounded-lg hover:bg-[#912018] cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
