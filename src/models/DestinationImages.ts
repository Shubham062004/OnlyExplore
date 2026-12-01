import mongoose, { Schema, Document } from 'mongoose';

export interface IGalleryItem {
  url: string;
  label: string;
  category?: string;
  caption?: string;
  source?: string;
  attribution?: string;
  query?: string;
  verified?: boolean;
}

export interface IDestinationImages extends Document {
  destination: string;
  slug?: string;
  heroImage: string | null;
  heroAttribution?: string;
  heroSource?: string;
  gallery: IGalleryItem[];
  cacheVersion?: number;
  lastFetched: Date;
}

const DestinationImagesSchema = new Schema<IDestinationImages>({
  destination: { type: String, required: true, unique: true },
  slug: { type: String, index: true },
  heroImage: { type: String, default: null },
  heroAttribution: { type: String },
  heroSource: { type: String },
  gallery: [{
    url: { type: String, required: true },
    label: { type: String, required: true },
    category: { type: String },
    caption: { type: String },
    source: { type: String },
    attribution: { type: String },
    query: { type: String },
    verified: { type: Boolean, default: true },
  }],
  cacheVersion: { type: Number, default: 2 },
  lastFetched: { type: Date, default: Date.now },
});

export default mongoose.models.DestinationImages ||
  mongoose.model<IDestinationImages>('DestinationImages', DestinationImagesSchema);
