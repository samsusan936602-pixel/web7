import Link from "next/link";
import { notFound } from "next/navigation";
import { policies } from "@/data/policies";

type PolicyPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return policies.map((policy) => ({
    slug: policy.slug
  }));
}

export async function generateMetadata({ params }: PolicyPageProps) {
  const { slug } = await params;
  const policy = policies.find((item) => item.slug === slug);

  if (!policy) {
    return {};
  }

  return {
    title: `${policy.title} | SLOW PAPER`,
    description: policy.summary
  };
}

export default async function PolicyPage({ params }: PolicyPageProps) {
  const { slug } = await params;
  const policy = policies.find((item) => item.slug === slug);

  if (!policy) {
    notFound();
  }

  return (
    <main className="policy-page">
      <nav className="policy-nav" aria-label="Policy navigation">
        <Link href="/">SLOW PAPER</Link>
        <Link href="/#policies">All policies</Link>
      </nav>

      <article className="policy-article">
        <p className="policy-label">Store policy</p>
        <h1>{policy.title}</h1>
        <p className="policy-summary">{policy.summary}</p>
        <dl className="policy-meta">
          <div><dt>Status</dt><dd>{policy.status}</dd></div>
          <div><dt>Last reviewed</dt><dd>{policy.lastReviewed}</dd></div>
        </dl>

        <div className="policy-list">
          {policy.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              <p>{section.body}</p>
            </section>
          ))}
        </div>

        <p className="policy-note">
          This review draft is not legal advice and does not enable commerce. Merchant identity, operating markets,
          fulfillment, taxes, payment services, support channels, and applicable law must be approved before launch.
        </p>
      </article>
    </main>
  );
}
