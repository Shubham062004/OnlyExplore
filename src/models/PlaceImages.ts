import mongoose, { Schema, Document } from 'mongoose';

export interface IPlaceImages extends Document {
  placeKey: string;       // e.g. "v2:lingaraja-temple-bhubaneswar"
  placeName: string;
  cityName: string;
  images: string[];
  source?: string;
  attribution?: string;
  query?: string;
  verified?: boolean;
  cacheVersion?: number;
  lastFetched: Date;
}

const PlaceImagesSchema = new Schema<IPlaceImages>({
  placeKey: { type: String, required: true, unique: true, index: true },
  placeName: { type: String, required: true },
  cityName: { type: String, required: true },
  images: [{ type: String }],
  source: { type: String },
  attribution: { type: String },
  query: { type: String },
  verified: { type: Boolean, default: true },
  cacheVersion: { type: Number, default: 2 },
  lastFetched: { type: Date, default: Date.now },
});

export default mongoose.models.PlaceImages ||
  mongoose.model<IPlaceImages>('PlaceImages', PlaceImagesSchema);
