import LinkCheckPublicPage, { buildLinkCheckMetadata } from '@/components/legal/LinkCheckPublicPage';
export const metadata = buildLinkCheckMetadata('terms');
export default function Page() { return <LinkCheckPublicPage pageKey="terms" />; }
