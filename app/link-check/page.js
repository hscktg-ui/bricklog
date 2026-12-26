import LinkCheckPublicPage, { buildLinkCheckMetadata } from '@/components/legal/LinkCheckPublicPage';
export const metadata = buildLinkCheckMetadata('overview');
export default function Page() { return <LinkCheckPublicPage pageKey="overview" />; }
