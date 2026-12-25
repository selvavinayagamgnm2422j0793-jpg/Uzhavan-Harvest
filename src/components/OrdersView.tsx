import React from 'react';
import { Bell, Check } from 'lucide-react';
import { ORDER_STAGES } from '../data/seedCatalog';
import { markNotificationRead, updateOrderStatus } from '../services/firestoreService';
import type { NotificationItem, OrderRecord, Product } from '../types';
import { AuthGateCard } from './AuthGateCard';
import { SmartImage } from './SmartImage';

interface OrdersViewProps {
  currentUserId?: string;
  orders: OrderRecord[];
  products?: Product[];
  notifications: NotificationItem[];
  onSignIn: () => void | Promise<void>;
  onGoShop: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  currentUserId,
  orders,
  products = [],
  notifications,
  onSignIn,
  onGoShop,
}) => {
  if (!currentUserId) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <AuthGateCard
          title="Track your harvest orders in real time"
          description="Sign in with Google to view live farm-to-doorstep fulfillment stages, payment receipts, and order notifications."
          onSignIn={onSignIn}
        />
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[#E3E6DF] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#18221B]">
            Live Order Tracking
          </h1>
          <p className="text-sm text-[#56635A]">
            Status updates sync automatically as farmers accept, pack, and dispatch your harvest.
          </p>
        </div>
        <div className="text-xs text-[#56635A] font-mono tabular-nums">
          {orders.length} orders · {unreadCount} unread alerts
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-5">
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-4">
              <p className="font-medium text-[#18221B]">No orders yet</p>
              <p className="text-sm text-[#56635A]">
                Once you place an order, every fulfillment stage from farm confirmation to delivery appears here live.
              </p>
              <button
                onClick={onGoShop}
                className="px-5 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
              >
                Browse fresh harvests
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const stageIdx = ORDER_STAGES.findIndex((s) => s.key === order.status);
              const isCancelled = order.status === 'cancelled';
              const matchedProduct = products.find((p) => p.id === order.productId);
              const thumbSrc = matchedProduct?.imageUrl || matchedProduct?.images?.[0] || '';

              return (
                <article
                  key={order.id}
                  className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                        <SmartImage
                          src={thumbSrc}
                          alt={order.productTitle}
                          fallbackLabel={order.productTitle}
                          productTitle={order.productTitle}
                          category={matchedProduct?.categorySlug}
                          subcategory={matchedProduct?.subcategory}
                          fit="cover"
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-[#56635A] flex flex-wrap items-center gap-2">
                          <span className="font-mono font-medium text-[#18221B]">{order.orderNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.farmName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.shippingCity}</span>
                        </div>
                        <h2 className="font-display text-lg font-semibold text-[#18221B]">
                          {order.productTitle}
                        </h2>
                        <p className="text-xs text-[#56635A]">
                          {order.quantity} {order.unit} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                        </p>
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <p className="font-mono text-lg font-semibold text-[#18221B] tabular-nums">
                        ₹{order.totalAmount.toLocaleString('en-IN')}
                      </p>
                      <p
                        className={`text-xs font-medium capitalize ${
                          isCancelled
                            ? 'text-[#B42318]'
                            : order.status === 'delivered'
                            ? 'text-[#1E5631]'
                            : 'text-[#B4690E]'
                        }`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </p>
                    </div>
                  </div>

                  {!isCancelled && (
                    <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2">
                      {ORDER_STAGES.map((stage, idx) => {
                        const completed = stageIdx >= idx;
                        return (
                          <div key={stage.key} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                completed ? 'bg-[#1E5631]' : 'bg-[#E3E6DF]'
                              }`}
                            />
                            <p
                              className={`text-[11px] leading-tight ${
                                completed ? 'text-[#18221B] font-medium' : 'text-[#86928A]'
                              }`}
                            >
                              {stage.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E3E6DF] text-xs text-[#56635A]">
                    <span className="font-mono truncate max-w-[260px]">
                      Ref: {order.paymentRef || order.paymentOrderId}
                    </span>
                    {(order.status === 'placed' || order.status === 'confirmed') && (
                      <button
                        onClick={() => void updateOrderStatus({ order, status: 'cancelled' })}
                        className="text-[#B42318] font-medium hover:underline cursor-pointer"
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        <aside className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#18221B] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#1E5631]" /> Notifications
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#56635A]">{notifications.length}</span>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#56635A]">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-[#E3E6DF]">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-xs ${n.read ? 'text-[#56635A]' : 'font-semibold text-[#18221B]'}`}>
                      {n.title}
                    </p>
                    {!n.read && (
                      <button
                        onClick={() => void markNotificationRead(n.id)}
                        aria-label="Mark as read"
                        className="text-[#1E5631] hover:opacity-70 cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#56635A] leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
