import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';
import { geoPointSchema } from '../../core/db/geoPoint.js';
import type { GeoPoint } from '../../core/db/geoPoint.js';

export const ORDER_STATUSES = [
  'pending',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_SOURCES = ['whatsapp', 'staff', 'app'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export interface IOrderAddress {
  addressId?: Types.ObjectId;
  /** Snapshot taken at order time so later address edits do not rewrite history. */
  text: string;
  location?: GeoPoint;
}

export interface IOrderItem {
  productId: Types.ObjectId;
  /** Snapshots so later catalogue edits do not rewrite history. */
  nameAr: string;
  unit?: string;
  price: number;
  quantity: number;
}

export interface IStatusChange {
  status: OrderStatus;
  at: Date;
}

export interface IOrder {
  code: string;
  customerId: Types.ObjectId;
  /** Human-readable summary; free text for WhatsApp orders, generated from `items` for app orders. */
  itemsText: string;
  /** Catalogue lines (app orders only); their stock was deducted when the order was placed. */
  items: IOrderItem[];
  address: IOrderAddress;
  status: OrderStatus;
  /** Timestamp of every status the order has entered, oldest first. */
  statusHistory: IStatusChange[];
  /** Delivery person responsible for this order; delivery staff see only their own. */
  assignedTo?: Types.ObjectId;
  source: OrderSource;
  /** WhatsApp message id; makes webhook redeliveries idempotent. */
  externalId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type OrderDoc = HydratedDocument<IOrder>;

const orderSchema = new Schema<IOrder>(
  {
    code: { type: String, required: true, unique: true, immutable: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    itemsText: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
    items: {
      type: [
        new Schema<IOrderItem>(
          {
            productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
            nameAr: { type: String, required: true },
            unit: { type: String },
            price: { type: Number, required: true, min: 0 },
            quantity: { type: Number, required: true, min: 1 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    address: {
      type: new Schema(
        {
          addressId: { type: Schema.Types.ObjectId, ref: 'Address' },
          text: { type: String, required: true, trim: true, maxlength: 400 },
          location: { type: geoPointSchema, required: false },
        },
        { _id: false },
      ),
      required: true,
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', required: true },
    statusHistory: {
      type: [
        new Schema<IStatusChange>(
          {
            status: { type: String, enum: ORDER_STATUSES, required: true },
            at: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    source: { type: String, enum: ORDER_SOURCES, required: true },
    externalId: { type: String, maxlength: 200 },
  },
  { timestamps: true },
);

orderSchema.index(
  { externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
);
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ assignedTo: 1, createdAt: -1 });
orderSchema.index({ 'items.productId': 1 });

export const OrderModel = model<IOrder>('Order', orderSchema);
