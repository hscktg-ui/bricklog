import LinkCheckPublicPage, { buildLinkCheckMetadata } from '@/components/legal/LinkCheckPublicPage';
export const metadata = buildLinkCheckMetadata('privacy');
export default function Page() { return <LinkCheckPublicPage pageKey="privacy" />; }
