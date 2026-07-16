import type { LocalPreviewProduct } from "@/data/catalog.preview.generated";

type Detail = {
  label: string;
  value: string;
};

export type LocalProductDetailCopy = {
  description: string;
  details: Detail[];
};

const categoryIntroductions: Record<string, string> = {
  "Fountain Pens": "A considered fountain pen for unhurried notes and personal correspondence.",
  Inks: "An ink selection for letters, lists, and the everyday pleasure of putting pen to paper.",
  "Ballpoint & Rollerball Pens": "A writing instrument for the steady rhythm of daily notes and correspondence.",
  Paper: "A paper piece for notes, letters, and pages kept close to hand.",
  "Desk Accessories": "A desk accessory for an intentional, well-ordered writing space.",
  "Leather Accessories": "A leather accessory for keeping writing essentials close and considered.",
  "Stickers & Stamps": "A finishing detail for journals, letters, and small paper rituals.",
  "Washi Tape": "A paper accent for marking, layering, and personalising the page.",
};

export function getLocalProductDetailCopy(product: LocalPreviewProduct): LocalProductDetailCopy {
  const introduction = categoryIntroductions[product.category] ?? "A considered piece for a slower paper ritual.";

  return {
    description: `${product.title} by ${product.vendor}. ${introduction}`,
    details: [
      { label: "Category", value: product.category },
      { label: "Maker", value: product.vendor },
      { label: product.images.length === 1 ? "Image view" : "Image views", value: String(product.images.length) },
      { label: "Availability", value: product.stockStatus === "low-stock" ? "Few left" : "In stock" },
      { label: "Order limit", value: `${product.inventoryLimit} per order` },
      { label: "Selection", value: "One default selection" },
    ],
  };
}
