import type {
  CatalogImage,
  ProductSpecification,
  ProductVariant,
} from "@/data/catalog.schema";

export type ProductCategory =
  | "Fountain Pens"
  | "Inks"
  | "Ballpoint & Rollerball Pens"
  | "Paper"
  | "Desk Accessories"
  | "Leather Accessories"
  | "Refills & Converters"
  | "Gift Sets"
  | "Stickers & Stamps"
  | "Washi Tape";

export type CatalogStatus = "audited" | "local-concept";

export type Product = {
  id: string;
  catalogStatus?: CatalogStatus;
  handle: string;
  shopifyProductId: string | null;
  defaultVariantId: string;
  title: string;
  category: ProductCategory;
  vendor?: string;
  supplierProductId?: string;
  sourceProductUrl?: string;
  sourceRetrievedAt?: string;
  rightsNote?: string;
  price: number;
  currency: string;
  compareAtPrice?: number;
  image: string;
  imageAlt: string;
  description: string;
  materials: string[];
  safetyNotes: string[];
  specifications?: ProductSpecification[];
  tags: string[];
  images?: CatalogImage[];
  variants?: ProductVariant[];
  stockStatus: "in-stock" | "low-stock" | "preorder" | "sold-out";
};

export type CartLine = {
  productId: string;
  variantId: string;
  quantity: number;
};

export type StorefrontCatalog = {
  products: Product[];
  categories: ProductCategory[];
};
