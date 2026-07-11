import type {
  CatalogImage,
  ProductSpecification,
  ProductVariant,
} from "@/data/catalog.schema";

export type ProductCategory =
  | "Letter Writing"
  | "Journaling"
  | "Planner"
  | "Desk Writing"
  | "Gift Sets";

export type Product = {
  id: string;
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
