import type { ProductVariant } from "../../data/catalog.schema.ts";

export function getOptionNames(variants: ProductVariant[]): string[] {
  const names: string[] = [];
  for (const variant of variants) {
    for (const name of Object.keys(variant.options)) if (!names.includes(name)) names.push(name);
  }
  return names;
}

export function getOptionValues(variants: ProductVariant[], optionName: string): string[] {
  const values: string[] = [];
  for (const variant of variants) {
    const value = variant.options[optionName];
    if (value && !values.includes(value)) values.push(value);
  }
  return values;
}

export function getSelectableOptionNames(variants: ProductVariant[]): string[] {
  return getOptionNames(variants).filter((name) => getOptionValues(variants, name).length > 1);
}

export function selectVariantForOption(
  variants: ProductVariant[],
  current: ProductVariant,
  optionName: string,
  value: string,
): ProductVariant | undefined {
  const candidates = variants.filter((variant) => variant.options[optionName] === value);
  return candidates.sort((left, right) => {
    if (left.available !== right.available) return left.available ? -1 : 1;
    const score = (variant: ProductVariant) => Object.entries(current.options)
      .filter(([name]) => name !== optionName)
      .reduce((total, [name, selected]) => total + (variant.options[name] === selected ? 1 : 0), 0);
    return score(right) - score(left);
  })[0];
}

export function isOptionValueAvailable(
  variants: ProductVariant[],
  current: ProductVariant,
  optionName: string,
  value: string,
): boolean {
  return variants.some((variant) => variant.available && variant.options[optionName] === value &&
    Object.entries(current.options).every(([name, selected]) =>
      name === optionName || variant.options[name] === selected ||
      !variants.some((candidate) => candidate.available && candidate.options[optionName] === value && candidate.options[name] === selected)));
}
