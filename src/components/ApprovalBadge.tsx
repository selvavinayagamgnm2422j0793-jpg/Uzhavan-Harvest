import React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { Product } from '../types';

export function getNormalizedApprovalStatus(product: Pick<Product, 'approvalStatus' | 'status'>): 'PENDING' | 'APPROVED' | 'REJECTED' {
  if (product.approvalStatus === 'PENDING' || product.approvalStatus === 'APPROVED' || product.approvalStatus === 'REJECTED') {
    return product.approvalStatus;
  }
  if (product.status === 'pending') return 'PENDING';
  if (product.status === 'rejected') return 'REJECTED';
  return 'APPROVED';
}

export const ApprovalBadge: React.FC<{ product: Pick<Product, 'approvalStatus' | 'status'> }> = ({
  product,
}) => {
  const status = getNormalizedApprovalStatus(product);
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EAF2EC] text-[#1E5631] whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        APPROVED
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF3F2] text-[#B42318] whitespace-nowrap">
        <XCircle className="w-3 h-3" />
        REJECTED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF6E6] text-[#9A5B06] whitespace-nowrap">
      <Clock className="w-3 h-3" />
      PENDING
    </span>
  );
};
