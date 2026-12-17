import type { APIRoute } from 'astro';
import { BLOG_POSTS } from '@/content/site-content';
import { PRIMARY_ORIGIN } from '@/config/hosts';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const items = BLOG_POSTS.map((post) => {
    const url = `${PRIMARY_ORIGIN}/blog/${post.slug}`;
    const pubDate = new Date(post.publishedIso || '2026-12-17T00:00:00Z').toUTCString();
    return [
      '    <item>',
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${escapeXml(url)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
      `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
      `      <category>${escapeXml(post.category)}</category>`,
      `      <description>${escapeXml(post.excerpt)}</description>`,
      '    </item>',
    ].join('\n');
  }).join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>newyear.date — 100% Free Browser-Local Tools &amp; Offline AI Playbooks</title>
    <link>${PRIMARY_ORIGIN}/blog</link>
    <atom:link href="${PRIMARY_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Guides on free browser-local tools, digital free will, WebGPU AI, first-principles compute, open-source WASM, and offline hybrid RAG.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date('2026-12-17T00:00:00Z').toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;

  return new Response(rss, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
    },
  });
};
