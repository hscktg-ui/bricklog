import LinkCheckPublicPage, { buildLinkCheckMetadata } from '@/components/legal/LinkCheckPublicPage';
export const metadata = buildLinkCheckMetadata('support');
export default function Page() { return <LinkCheckPublicPage pageKey="support" />; }
