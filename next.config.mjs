const isDev = process.env.NODE_ENV === 'development';

// Security headers for every page. Scripts may run inline because Next.js and the theme switcher inject small inline
// scripts (a nonce-based policy would need every page to carry a per-request nonce); everything else is locked down:
// nothing loads from other sites, the app cannot be framed (clickjacking), forms only post back to Skillbridge,
// and plugins and <base> tricks are off. Development also allows eval and websockets for hot reloading.
const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
].join('; ');

const securityHeaders = [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    // browsers remember to use https only when the site is served over https
    ...((process.env.APP_URL ?? '').startsWith('https://') ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
    // the browser tests build into their own folder so they never disturb a running `npm run dev`
    distDir: process.env.NEXT_DIST_DIR || '.next',
    poweredByHeader: false,
    // keep compiled routes in memory during development instead of evicting after 5 pages or 60 s
    onDemandEntries: {
        maxInactiveAge: 60 * 60 * 1000,
        pagesBufferLength: 100,
    },
    experimental: {
        staleTimes: {
            dynamic: 180,
            static: 300,
        },
        serverActions: {
            bodySizeLimit: '5mb' // uploads are capped at 4 MB, plus form overhead
        }
    },
    async headers() {
        // proof files (app/api/evidence) send their own, stricter policy
        return [{ source: '/((?!api/evidence/).*)', headers: securityHeaders }];
    },
};

export default nextConfig;
