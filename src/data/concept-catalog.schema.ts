import type { ProductCategory } from "@/commerce/domain/types";

export const CONCEPT_CATALOG_STATUS = "local-concept" as const;

export type ConceptCatalogStatus = typeof CONCEPT_CATALOG_STATUS;

export type ProductImageMatchReview = {
  productHandle: string;
  imageId: string;
  decision: "approved" | "rejected";
  reviewer: string;
  reviewedAt: string;
  exactProductMatch: boolean;
  exactVariantMatch: boolean;
  sourceProductUrl: string;
  sourceImageUrl: string;
  observedSubject: string;
  rejectionReasons: string[];
};

export type ConceptImage = {
  id: string;
  productHandle: string;
  sourceUrl: string;
  sourcePageUrl: string;
  licenseId: string;
  licenseUrl: string;
  creator?: string;
  licenseChecked: true;
  retrievedAt: string;
  watermark: false;
  branded: false;
  localPath: string;
  src: string;
  width: number;
  height: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  sha256: string;
  alt: string;
  visualReview: "passed";
};

export type ConceptVariant = {
  id: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price: number;
  currency: "USD";
  available: boolean;
  imageId?: string;
};

export type ConceptProduct = {
  catalogStatus: ConceptCatalogStatus;
  id: string;
  handle: string;
  title: string;
  category: ProductCategory;
  vendor: "SLOW PAPER";
  sourceProductUrl: string;
  sourceRetrievedAt: string;
  rightsNote: string;
  description: string;
  materials: string[];
  safetyNotes: string[];
  specifications: Array<{ label: string; value: string }>;
  tags: string[];
  images: string[];
  variants: ConceptVariant[];
};
