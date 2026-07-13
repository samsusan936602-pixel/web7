import type { ProductCategory } from "@/commerce/domain/types";

export type CatalogImage = {
  id: string;
  src: string;
  localPath: string;
  alt: string;
  width: number;
  height: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  sha256: string;
  sourceUrl: string;
  sourcePageUrl?: string;
  licenseId?: string;
  licenseUrl?: string;
  creator?: string;
  retrievedAt?: string;
  rightsBasis:
    | "unverified"
    | "supplier-authorized"
    | "manufacturer-authorized"
    | "licensed-library"
    | "merchant-owned";
};

export type ProductVariant = {
  id: string;
  sku: string;
  supplierSku?: string;
  title: string;
  options: Record<string, string>;
  price: number;
  currency: string;
  compareAtPrice?: number;
  available: boolean;
  weightGrams?: number;
  barcode?: string;
  imageId?: string;
};

export type ProductSpecification = {
  label: string;
  value: string;
};

export type CatalogProduct = {
  id: string;
  handle: string;
  title: string;
  category: ProductCategory;
  vendor: string;
  supplierProductId: string;
  sourceProductUrl: string;
  sourceRetrievedAt: string;
  sourceEvidencePath: string;
  safetyEvidencePath: string;
  sourceWarnings: string[];
  rightsNote: string;
  description: string;
  materials: string[];
  safetyNotes: string[];
  specifications: ProductSpecification[];
  tags: string[];
  images: CatalogImage[];
  variants: ProductVariant[];
};
