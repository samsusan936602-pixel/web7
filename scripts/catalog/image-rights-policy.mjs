export const UNVERIFIED_IMAGE_RIGHTS_NOTE = "Image reuse authorization is unverified.";

export function hasUnverifiedImage(product) {
  return (product?.images ?? []).some((image) => image?.rightsBasis === "unverified");
}

export function storefrontRightsNote(product) {
  return hasUnverifiedImage(product) ? UNVERIFIED_IMAGE_RIGHTS_NOTE : product.rightsNote;
}

export function validateRightsNote(product, label) {
  return hasUnverifiedImage(product) && product.rightsNote !== UNVERIFIED_IMAGE_RIGHTS_NOTE
    ? [`${label}.rightsNote must be \"${UNVERIFIED_IMAGE_RIGHTS_NOTE}\" when image reuse authorization is unverified`]
    : [];
}
